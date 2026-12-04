package de.solvex.radiomischwerk.data.station

import de.solvex.radiomischwerk.model.*
import java.util.UUID
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

class DefaultSongRatingsRepository internal constructor(
    private val api: SongRatingsApi,
    private val scope: CoroutineScope,
    private val newCommandId: () -> String,
) : SongRatingsRepository {
    constructor(api: SongRatingsApi) : this(api, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate), { UUID.randomUUID().toString() })

    private val mutableState = MutableStateFlow(SongRatingsState())
    override val state = mutableState.asStateFlow()
    private var foreground: Job? = null
    private var recentLoop: Job? = null
    private var recentRequest: Job? = null
    private var settingsRequest: Job? = null
    private var pageVisible = false
    private val pending = mutableMapOf<String, SongRatingCommand>()
    private val saving = mutableSetOf<String>()
    // Eine langsamere Listenantwort darf eine inzwischen bestätigte eigene Stimme nicht zurücksetzen.
    private var confirmedVersion = 0L
    private val confirmedSongs = mutableMapOf<String, Long>()

    override fun setForeground(visible: Boolean) {
        if (!visible) { foreground?.cancel(); foreground = null; recentLoop?.cancel(); recentLoop = null; return }
        if (foreground?.isActive == true) return
        mutableState.update { it.copy(visibility = ChartsVisibility.UNKNOWN) }
        foreground = scope.launch {
            while (isActive) { loadVisibility().join(); delay(5_000) }
        }
        recentLoop = scope.launch {
            while (isActive) {
                if (state.value.visibility == ChartsVisibility.VISIBLE && (pageVisible || state.value.recent == null)) loadRecent()
                delay(5_000)
            }
        }
    }

    override fun setPageVisible(visible: Boolean) {
        pageVisible = visible
        if (visible) refresh()
    }

    override fun refresh() {
        scope.launch { loadVisibility().join(); if (state.value.visibility == ChartsVisibility.VISIBLE) loadRecent() }
    }

    private fun loadVisibility(): Job {
        settingsRequest?.takeIf { it.isActive }?.let { return it }
        return scope.launch {
            try {
                val visibility = if (api.getVisibility()) ChartsVisibility.VISIBLE else ChartsVisibility.HIDDEN
                mutableState.update { it.copy(visibility = visibility) }
                if (visibility == ChartsVisibility.VISIBLE && state.value.recent == null) loadRecent()
            } catch (cancelled: CancellationException) {
                // Ein API-Timeout ist ebenfalls unbekannt; Hintergrundwechsel kündigen nur den Abfragetakt.
                mutableState.update { it.copy(visibility = ChartsVisibility.UNKNOWN) }
                if (cancelled !is TimeoutCancellationException) throw cancelled
            } catch (_: Exception) { mutableState.update { it.copy(visibility = ChartsVisibility.UNKNOWN) } }
        }.also { settingsRequest = it }
    }

    private fun loadRecent() {
        if (recentRequest?.isActive == true) return
        recentRequest = scope.launch {
            mutableState.update { it.copy(loading = true) }
            val version = confirmedVersion
            try {
                val recent = api.getRecent()
                val current = state.value
                val sameMonth = current.recent?.month == recent.month
                val protectedSongs = if (sameMonth) current.recent?.songs.orEmpty()
                    .filter { (confirmedSongs[it.id] ?: 0L) > version }.associateBy { it.id } else emptyMap()
                val merged = recent.copy(songs = recent.songs.map { song -> protectedSongs[song.id]?.let { song.copy(stars = it.stars) } ?: song })
                if (!sameMonth) { pending.clear(); confirmedSongs.clear() }
                else pending.keys.retainAll(recent.songs.map { it.id }.toSet())
                confirmedSongs.keys.retainAll(recent.songs.map { it.id }.toSet())
                mutableState.update { it.copy(recent = merged, loading = false, loadFailed = false,
                    actions = if (sameMonth) it.actions.filterKeys { id -> id in pending || id in saving } else emptyMap()) }
            } catch (cancelled: CancellationException) {
                mutableState.update { it.copy(loading = false, loadFailed = true) }
                if (cancelled !is TimeoutCancellationException) throw cancelled
            } catch (_: Exception) { mutableState.update { it.copy(loading = false, loadFailed = true) } }
        }
    }

    override fun rate(songId: String, stars: Int) {
        if (stars !in 0..5) return
        scope.launch {
            val current = state.value
            val recent = current.recent ?: return@launch
            if (current.visibility != ChartsVisibility.VISIBLE || current.loadFailed || recent.songs.none { it.id == songId } || songId in saving) return@launch
            val command = pending[songId]?.takeIf { it.month == recent.month && it.stars == stars }
                ?: SongRatingCommand(newCommandId(), recent.month, songId, stars)
            pending[songId] = command
            save(command)
        }
    }

    override fun retry(songId: String) {
        val command = pending[songId] ?: return
        rate(songId, command.stars)
    }

    private suspend fun save(command: SongRatingCommand) {
        saving += command.songId
        mutableState.update { it.copy(actions = it.actions + (command.songId to SongRatingAction(command.stars, saving = true))) }
        try {
            val receipt = api.submit(command)
            require(receipt.month == command.month && receipt.songId == command.songId && receipt.stars == command.stars)
            confirmedVersion++
            confirmedSongs[command.songId] = confirmedVersion
            if (pending[command.songId] == command) pending.remove(command.songId)
            mutableState.update { current ->
                val recent = current.recent
                if (recent?.month != receipt.month) current else current.copy(
                    recent = recent.copy(songs = recent.songs.map { if (it.id == receipt.songId) it.copy(stars = receipt.stars) else it }),
                    actions = current.actions - command.songId)
            }
        } catch (cancelled: CancellationException) {
            failed(command)
            if (cancelled !is TimeoutCancellationException) throw cancelled
        } catch (_: Exception) { failed(command) }
        finally { saving -= command.songId }
    }

    private fun failed(command: SongRatingCommand) {
        mutableState.update { current -> if (current.recent?.month != command.month) current else current.copy(
            actions = current.actions + (command.songId to SongRatingAction(command.stars, saving = false, failed = true))) }
    }
}
