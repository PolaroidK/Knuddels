package de.solvex.radiomischwerk.data.station

import android.content.Context

import de.solvex.radiomischwerk.model.BroadcastMode
import de.solvex.radiomischwerk.model.StationSnapshot
import de.solvex.radiomischwerk.model.StationStatus
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import de.solvex.radiomischwerk.model.TrackMetadata
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class DefaultStationRepository internal constructor(
    private val http: TextHttpClient,
    private val nowMillis: () -> Long = System::currentTimeMillis,
    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO),
    private val elapsedMillis: () -> Long = { System.nanoTime() / 1_000_000 },
) : StationRepository {
    constructor() : this(UrlConnectionTextHttpClient())
    constructor(context: Context) : this(
        UrlConnectionTextHttpClient { StationNetwork.openConnection(context.applicationContext, it) },
    )

    private val requestMutex = Mutex()
    private val pendingRequests = mutableMapOf<String, Deferred<String>>()
    private val mutableSnapshot = MutableStateFlow(StationSnapshot())
    override val snapshot: StateFlow<StationSnapshot> = mutableSnapshot.asStateFlow()
    private val mutableHistory = MutableStateFlow(TrackHistorySnapshot())
    override val history: StateFlow<TrackHistorySnapshot> = mutableHistory.asStateFlow()

    @Volatile private var generation = 0L
    @Volatile private var trackRevision = 0L
    @Volatile private var screenVisible = false
    @Volatile private var playbackWanted = false
    private var statusJob: Job? = null
    private var trackJob: Job? = null
    private var modeJob: Job? = null
    private var historyJob: Job? = null
    @Volatile private var historyGeneration = 0L

    override suspend fun refreshStatus() {
        val selectedGeneration = generation
        refreshStatusFor(selectedGeneration)
    }

    override fun setScreenVisible(visible: Boolean) {
        screenVisible = visible
        reconcilePolling()
        reconcileHistoryPolling()
    }

    override fun setPlaybackWanted(wanted: Boolean) {
        playbackWanted = wanted
        reconcilePolling()
    }

    override fun startObserving() = setScreenVisible(true)

    override fun stopObserving() = setScreenVisible(false)

    private fun reconcileHistoryPolling() {
        synchronized(this) {
            if (!screenVisible) {
                historyGeneration += 1
                historyJob?.cancel()
                historyJob = null
            } else if (historyJob?.isActive != true) {
                val selectedGeneration = ++historyGeneration
                historyJob = scope.launch { historyPolling(selectedGeneration) }
            }
        }
    }

    private suspend fun historyPolling(selectedGeneration: Long) {
        while (screenVisible && historyGeneration == selectedGeneration) {
            val startedAt = elapsedMillis()
            val nextDelay = try {
                val entries = TrackHistoryParser.parse(getShared(StationEndpoints.history), nowMillis())
                synchronized(this) {
                    if (screenVisible && historyGeneration == selectedGeneration) {
                        mutableHistory.value = TrackHistorySnapshot(
                            entries = entries,
                            isLoading = false,
                            updatedAtEpochMillis = nowMillis(),
                        )
                    }
                }
                (StationEndpoints.historyIntervalMillis - (elapsedMillis() - startedAt)).coerceAtLeast(0)
            } catch (error: CancellationException) {
                if (error !is TimeoutCancellationException) throw error
                historyFailed(selectedGeneration)
                StationEndpoints.errorRetryMillis
            } catch (_: Exception) {
                historyFailed(selectedGeneration)
                StationEndpoints.errorRetryMillis
            }
            delay(nextDelay)
        }
    }

    private fun historyFailed(selectedGeneration: Long) {
        synchronized(this) {
            if (screenVisible && historyGeneration == selectedGeneration) {
                mutableHistory.value = mutableHistory.value.copy(isLoading = false, hasError = true)
            }
        }
    }

    private fun reconcilePolling() {
        synchronized(this) {
            val shouldPoll = screenVisible || playbackWanted
            if (!shouldPoll) {
                if (statusJob != null || trackJob != null || modeJob != null) {
                    generation += 1
                    statusJob?.cancel()
                    trackJob?.cancel()
                    modeJob?.cancel()
                    statusJob = null
                    trackJob = null
                    modeJob = null
                }
                return
            }
            if (statusJob?.isActive == true && trackJob?.isActive == true && modeJob?.isActive == true) return

            generation += 1
            val selectedGeneration = generation
            statusJob?.cancel()
            trackJob?.cancel()
            modeJob?.cancel()
            statusJob = scope.launch { statusPolling(selectedGeneration) }
            trackJob = scope.launch { trackPolling(selectedGeneration) }
            modeJob = scope.launch {
                modePolling(selectedGeneration, StationEndpoints.broadcastMode) { state, response ->
                    state.copy(mode = StationResponseParser.broadcastMode(response), modeUpdatedAtEpochMillis = nowMillis())
                }
            }
        }
    }

    private suspend fun loadTrack(): TrackMetadata? {
        var publicFailure: Exception? = null
        val projection = try {
            StationResponseParser.publicCurrentTrackProjection(getShared(StationEndpoints.currentTrack), nowMillis())
        } catch (error: CancellationException) {
            if (error !is TimeoutCancellationException) throw error
            publicFailure = error
            null
        } catch (error: Exception) {
            publicFailure = error
            null
        }
        // Ein frisches Offline-/Leersignal ist verbindlich und wird nicht durch Streamtexte ersetzt.
        if (projection?.authoritative == true) return projection.track
        val streamTrack = StationResponseParser.currentStreamTrack(getShared(StationEndpoints.status))
        if (streamTrack == null) publicFailure?.let { throw it }
        return streamTrack
    }

    /** Öffentliche Titelprojektion, ersatzweise die Streamstatistik; ohne eigenen Firestore-Listener. */
    private suspend fun trackPolling(selectedGeneration: Long) {
        while (isCurrent(selectedGeneration)) {
            if (mutableSnapshot.value.status == StationStatus.PAUSED) {
                delay(pausedCheckMillis)
                continue
            }
            val startedAt = elapsedMillis()
            val nextDelay = try {
                val track = loadTrack()
                synchronized(this) {
                    if (isCurrent(selectedGeneration) && mutableSnapshot.value.status != StationStatus.PAUSED) {
                        mutableSnapshot.value = mutableSnapshot.value.copy(track = track, updatedAtEpochMillis = nowMillis())
                    }
                }
                (StationEndpoints.currentTrackFallbackIntervalMillis - (elapsedMillis() - startedAt)).coerceAtLeast(0)
            } catch (error: CancellationException) {
                if (error is TimeoutCancellationException && isCurrent(selectedGeneration)) StationEndpoints.errorRetryMillis else throw error
            } catch (_: Exception) {
                StationEndpoints.errorRetryMillis
            }
            delay(nextDelay)
        }
    }

    private suspend fun statusPolling(selectedGeneration: Long) {
        while (isCurrent(selectedGeneration)) {
            refreshStatusFor(selectedGeneration)
            delay(StationEndpoints.statusIntervalMillis)
        }
    }

    private suspend fun modePolling(
        selectedGeneration: Long,
        url: String,
        update: (StationSnapshot, String) -> StationSnapshot,
    ) {
        while (isCurrent(selectedGeneration)) {
            if (mutableSnapshot.value.status == StationStatus.PAUSED) {
                delay(pausedCheckMillis)
                continue
            }

            val selectedRevision = trackRevision
            val startedAt = elapsedMillis()
            val nextDelay = try {
                val response = getShared(url)
                synchronized(this) {
                    val current = mutableSnapshot.value
                    if (isCurrent(selectedGeneration) && selectedRevision == trackRevision &&
                        current.status != StationStatus.PAUSED
                    ) {
                        mutableSnapshot.value = update(current, response).copy(updatedAtEpochMillis = nowMillis())

                    }
                }
                // Fünf Sekunden zwischen Abfragestarts; keine zusätzlichen fünf Sekunden nach der Antwort.
                (StationEndpoints.broadcastModeIntervalMillis - (elapsedMillis() - startedAt)).coerceAtLeast(0)
            } catch (error: CancellationException) {
                if (error is TimeoutCancellationException && isCurrent(selectedGeneration)) {
                    clearBroadcastMode(selectedGeneration)
                    StationEndpoints.errorRetryMillis
                } else {
                    throw error
                }
            } catch (_: Exception) {
                clearBroadcastMode(selectedGeneration)
                StationEndpoints.errorRetryMillis
            }
            delay(nextDelay)
        }
    }

    private fun clearBroadcastMode(selectedGeneration: Long) {
        synchronized(this) {
            if (isCurrent(selectedGeneration)) {
                mutableSnapshot.value = mutableSnapshot.value.copy(mode = BroadcastMode.UNKNOWN, modeUpdatedAtEpochMillis = null)
            }
        }
    }

    private suspend fun refreshStatusFor(selectedGeneration: Long) {
        val status = try {
            StationResponseParser.status(getShared(StationEndpoints.status))
        } catch (_: TimeoutCancellationException) {
            StationStatus.UNKNOWN
        } catch (error: CancellationException) {
            throw error
        } catch (_: Exception) {
            StationStatus.UNKNOWN
        }
        if (!isCurrent(selectedGeneration)) return

        synchronized(this) {
            if (!isCurrent(selectedGeneration)) return
            val previous = mutableSnapshot.value
            if (status == StationStatus.PAUSED && previous.status != StationStatus.PAUSED) {
                trackRevision += 1
            }
            mutableSnapshot.value = if (status == StationStatus.PAUSED) {
                previous.copy(
                    status = status,
                    mode = BroadcastMode.UNKNOWN,
                    modeUpdatedAtEpochMillis = null,
                    track = null,
                    updatedAtEpochMillis = nowMillis(),
                )
            } else {
                previous.copy(status = status, updatedAtEpochMillis = nowMillis())
            }
        }
    }

    private fun isCurrent(selectedGeneration: Long): Boolean =
        generation == selectedGeneration && (screenVisible || playbackWanted)

    private suspend fun getShared(url: String): String {
        val request = requestMutex.withLock {
            pendingRequests[url]?.takeIf { it.isActive }
                ?: scope.async { http.get(url) }.also { pendingRequests[url] = it }
        }
        try {
            return request.await()
        } finally {
            if (request.isCompleted) {
                requestMutex.withLock {
                    if (pendingRequests[url] === request) pendingRequests.remove(url)
                }
            }
        }
    }

    private companion object {
        const val pausedCheckMillis = 1_000L
    }
}
