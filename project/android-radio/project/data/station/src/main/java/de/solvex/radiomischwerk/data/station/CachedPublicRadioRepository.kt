package de.solvex.radiomischwerk.data.station

import android.content.Context
import de.solvex.radiomischwerk.model.PublicDataState
import de.solvex.radiomischwerk.model.PublicRadioDataSource
import de.solvex.radiomischwerk.model.PublicRadioRepository
import de.solvex.radiomischwerk.model.PublicSchedule
import de.solvex.radiomischwerk.model.PublicTeam
import de.solvex.radiomischwerk.model.PublicPageContent
import de.solvex.radiomischwerk.model.PublicContentRevisions
import de.solvex.radiomischwerk.model.PUBLIC_PAGE_IDS
import java.time.DayOfWeek
import java.time.Instant
import java.time.ZoneId
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.retryWhen
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.supervisorScope
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class CachedPublicRadioRepository internal constructor(
    private val source: PublicRadioDataSource,
    private val cache: PublicRadioCache,
    private val scope: CoroutineScope,
    private val nowMillis: () -> Long,
) : PublicRadioRepository {
    constructor(source: PublicRadioDataSource) : this(source, EmptyPublicRadioCache,
        CoroutineScope(SupervisorJob() + Dispatchers.IO), System::currentTimeMillis)
    constructor(context: Context, source: PublicRadioDataSource, cacheName: String = "public_radio_cache_v1") : this(source,
        PreferencesPublicRadioCache(context.applicationContext, cacheName, (source as? FirebaseRadioPublicDataSource)?.photoEmulator),
        CoroutineScope(SupervisorJob() + Dispatchers.IO), System::currentTimeMillis)

    private class Slot<T> {
        val state = MutableStateFlow(PublicDataState<T>())
        var request: Deferred<Result<T>>? = null
        var lastAttemptAt: Long? = null
    }
    private val teamSlot = Slot<PublicTeam>()
    private val weeks = ConcurrentHashMap<String, Slot<PublicSchedule>>()
    private val persistence = Mutex()
    private var foregroundJob: Job? = null
    private var contentJob: Job? = null
    private val pageSlots = PUBLIC_PAGE_IDS.associateWith { Slot<PublicPageContent>() }
    private val mutablePages = MutableStateFlow<Map<String, PublicPageContent>>(emptyMap())
    override val pages = mutablePages.asStateFlow()
    private val restored = scope.async(start = CoroutineStart.LAZY) {
        val saved = try { cache.load() } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) { PublicRadioCacheSnapshot() }
        saved.team?.let { teamSlot.state.value = it.copy(fromCache = true, isLoading = false) }
        saved.pages.forEach { (id, page) -> pageSlots[id]?.state?.value = PublicDataState(page, fromCache = true) }
        mutablePages.value = saved.pages
        val allowed = allowedWeeks()
        saved.weeks.filterKeys { it in allowed }.forEach { (week, state) ->
            weeks.getOrPut(week) { Slot() }.state.value = state.copy(fromCache = true, isLoading = false)
        }
    }

    override val team = teamSlot.state.asStateFlow()
    override fun schedule(monday: String): StateFlow<PublicDataState<PublicSchedule>> =
        weeks.getOrPut(monday) { Slot() }.state.asStateFlow()

    override fun preload() { scope.launch { restored.await(); refreshAllowed() } }

    @Synchronized override fun setForeground(visible: Boolean) {
        if (!visible) { foregroundJob?.cancel(); foregroundJob = null; contentJob?.cancel(); contentJob = null; return }
        if (foregroundJob?.isActive == true) return
        foregroundJob = scope.launch {
            restored.await()
            while (true) {
                refreshAllowed()
                delay(15_000)
            }
        }
        contentJob = scope.launch {
            restored.await()
            supervisorScope {
                var listenerHealthy = false
                launch {
                    source.observeContentRevisions().retryWhen { _, _ ->
                        listenerHealthy = false
                        delay(5_000)
                        true
                    }.catch { listenerHealthy = false }.collect { signal ->
                        if (!listenerHealthy) {
                            PUBLIC_PAGE_IDS.forEach { id -> launch { safely { getPageContentFresh(id) } } }
                            launch { safely { freshTeam() } }
                        }
                        listenerHealthy = true
                        // Jeder Teil darf unabhängig laden; ein langsames Profil blockiert keine Seite.
                        PUBLIC_PAGE_IDS.forEach { id -> launch { safely { syncPage(id, signal.pages[id] ?: 0) } } }
                        launch { safely { syncTeam(signal.team) } }
                    }
                }
                var first = true
                while (true) {
                    if (first || !listenerHealthy) {
                        first = false
                        PUBLIC_PAGE_IDS.forEach { id -> launch { safely { getPageContentFresh(id) } } }
                        launch { safely { freshTeam() } }
                    }
                    delay(10_000)
                }
            }
        }
    }

    private suspend fun refreshAllowed() {
        val allowed = allowedWeeks()
        weeks.keys.retainAll(allowed.toSet())
        supervisorScope {
            launch { safely { getTeam() } }
            allowed.forEach { week -> launch { safely { getSchedule(week) } } }
        }
    }

    override suspend fun getTeam(): PublicTeam {
        restored.await()
        return fetch(teamSlot, accept = { old, new -> old.contentRevision == null ||
            (new.contentRevision ?: -1) >= (old.contentRevision ?: -1) }) { source.getTeam() }.await().getOrThrow()
    }

    override suspend fun getSchedule(monday: String): PublicSchedule {
        restored.await()
        require(monday in allowedWeeks())
        return fetch(weeks.getOrPut(monday) { Slot() }, accept = { old, new -> (new.revision ?: -1) >= (old.revision ?: -1) }) { source.getSchedule(monday) }.await().getOrThrow()
    }

    override suspend fun refreshSchedule(monday: String): PublicSchedule {
        restored.await()
        require(monday in allowedWeeks())
        val slot = weeks.getOrPut(monday) { Slot() }
        // Einen bereits laufenden Abruf erst beenden, dann garantiert nach der Speicherung lesen.
        synchronized(slot) { slot.request }?.await()
        return fetch(slot, force = true, accept = { old, new -> (new.revision ?: -1) >= (old.revision ?: -1) }) {
            source.getSchedule(monday)
        }.await().getOrThrow()
    }

    override suspend fun getPageContent(pageId: String): PublicPageContent {
        restored.await()
        return getPageContentFresh(pageId)
    }

    private suspend fun getPageContentFresh(id: String): PublicPageContent {
        val slot = pageSlots.getValue(id)
        return fetch(slot, force = true, accept = { old, new -> new.revision >= old.revision }, publish = { page ->
            mutablePages.update { old -> if ((old[id]?.revision ?: -1) <= page.revision) old + (id to page) else old }
        }) { source.getPageContent(id) }.await().getOrThrow()
    }
    private suspend fun freshTeam() = fetch(teamSlot, force = true, accept = { old, new ->
        old.contentRevision == null || (new.contentRevision ?: -1) >= (old.contentRevision ?: -1)
    }) { source.getTeam() }.await().getOrThrow()

    private suspend fun syncPage(id: String, revision: Long) {
        restored.await()
        while ((mutablePages.value[id]?.revision ?: -1) < revision) {
            try { getPageContentFresh(id) }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { delay(5_000); continue }
            if ((mutablePages.value[id]?.revision ?: -1) < revision) delay(500)
        }
    }
    private suspend fun syncTeam(revision: Long) {
        restored.await()
        while ((teamSlot.state.value.data?.contentRevision ?: -1) < revision) {
            try { freshTeam() }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { delay(5_000); continue }
            if ((teamSlot.state.value.data?.contentRevision ?: -1) < revision) delay(500)
        }
    }

    private fun <T> fetch(slot: Slot<T>, force: Boolean = false, accept: (T, T) -> Boolean = { _, _ -> true },
        publish: (T) -> Unit = {}, load: suspend () -> T): Deferred<Result<T>> = synchronized(slot) {
        slot.request?.takeIf { it.isActive }?.let { return@synchronized it }
        val state = slot.state.value
        val cachedData = state.data
        val age = nowMillis() - (state.updatedAtEpochMillis ?: 0L)
        if (!force && cachedData != null && !state.fromCache && !state.refreshFailed && age in 0 until FRESH_MILLIS) {
            return@synchronized CompletableDeferred(Result.success(cachedData))
        }
        if (!force && state.refreshFailed && slot.lastAttemptAt?.let { nowMillis() - it in 0 until 30_000L } == true) {
            return@synchronized CompletableDeferred(if (cachedData != null) Result.success(cachedData)
                else Result.failure(IllegalStateException("Öffentliche Daten sind gerade nicht erreichbar")))
        }
        slot.lastAttemptAt = nowMillis()
        scope.async(start = CoroutineStart.LAZY) {
            slot.state.value = slot.state.value.copy(isLoading = true, refreshFailed = false)
            try {
                val data = load()
                val previous = slot.state.value.data
                if (previous == null || accept(previous, data)) slot.state.value = PublicDataState(data = data, updatedAtEpochMillis = nowMillis())
                else slot.state.value = slot.state.value.copy(isLoading = false)
                publish(slot.state.value.data ?: data)
                // Ein Schreibfehler darf einen bestätigten Netzstand nicht aus der Anzeige entfernen.
                safely { persist() }
                Result.success(slot.state.value.data ?: data)
            } catch (cancelled: CancellationException) {
                slot.state.value = slot.state.value.copy(isLoading = false)
                throw cancelled
            } catch (error: Exception) {
                slot.state.value = slot.state.value.copy(isLoading = false, refreshFailed = true)
                Result.failure(error)
            }
        }.also { slot.request = it; it.start() }
    }

    private suspend fun persist() = persistence.withLock {
        cache.save(PublicRadioCacheSnapshot(teamSlot.state.value.takeIf { it.data != null },
            weeks.filterKeys { it in allowedWeeks() }.mapNotNull { (week, slot) ->
                slot.state.value.takeIf { it.data != null }?.let { week to it }
            }.toMap(), pageSlots.mapNotNull { (id, slot) -> slot.state.value.data?.let { id to it } }.toMap()))
    }

    private fun allowedWeeks(): List<String> {
        val monday = Instant.ofEpochMilli(nowMillis()).atZone(ZoneId.of("Europe/Berlin"))
            .toLocalDate().with(DayOfWeek.MONDAY)
        return listOf(monday, monday.minusWeeks(1), monday.plusWeeks(1)).map { it.toString() }
    }

    private suspend fun safely(block: suspend () -> Unit) {
        try { block() } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { }
    }

    private companion object { const val FRESH_MILLIS = 60_000L }
}
