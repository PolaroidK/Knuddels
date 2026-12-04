package de.solvex.radiomischwerk.funktionen.sender

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.StationStatus
import java.io.IOException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class StationPollingTest {
    @Test
    fun autoDjConfirmationUsesItsOwnTimestampAndIsClearedOnFailure() = runTest {
        var failMode = false
        val repository = repository { url ->
            when (url) {
                StationEndpoints.broadcastMode -> if (failMode) throw IOException() else "autodj"
                StationEndpoints.currentTrack -> publicTrack(1, testScheduler.currentTime)
                else -> onlineStatus
            }
        }
        repository.startObserving()
        advanceTimeBy(5_001)
        assertEquals(de.solvex.radiomischwerk.model.BroadcastMode.AUTODJ, repository.snapshot.value.mode)
        assertEquals(5_000L, repository.snapshot.value.modeUpdatedAtEpochMillis)
        failMode = true
        advanceTimeBy(5_000)
        assertEquals(de.solvex.radiomischwerk.model.BroadcastMode.UNKNOWN, repository.snapshot.value.mode)
        assertNull(repository.snapshot.value.modeUpdatedAtEpochMillis)
    }
    @Test
    fun slowAndFailingModeDoesNotDelayOrBackOffTitles() = runTest {
        val starts = mutableListOf<Long>()
        val repository = repository { url ->
            when (url) {
                StationEndpoints.currentTrack -> {
                    starts += testScheduler.currentTime
                    delay(100)
                    publicTrack(starts.size, testScheduler.currentTime)
                }
                StationEndpoints.broadcastMode -> { delay(10_000); throw IOException() }
                else -> onlineStatus
            }
        }
        repository.startObserving()
        advanceTimeBy(1_001)
        assertEquals("Titel 1", repository.snapshot.value.track?.title)
        advanceTimeBy(10_000)
        assertEquals("Titel 11", repository.snapshot.value.track?.title)
        assertEquals((0..11).map { it * 1_000L }, starts)
    }

    @Test
    fun requestDurationDoesNotExtendTheFiveSecondCadence() = runTest {
        val starts = mutableListOf<Long>()
        val repository = repository { url ->
            if (url == StationEndpoints.currentTrack) {
                starts += testScheduler.currentTime
                delay(200)
                publicTrack(starts.size, testScheduler.currentTime)
            } else if (url == StationEndpoints.broadcastMode) "autodj" else onlineStatus
        }
        repository.startObserving()
        advanceTimeBy(3_100)
        runCurrent()
        assertEquals(listOf(0L, 1_000L, 2_000L, 3_000L), starts)
        assertEquals("Titel 3", repository.snapshot.value.track?.title)
    }

    @Test
    fun failedTitleRequestRetriesAfterThirtySecondsWithoutBlockingMode() = runTest {
        val starts = mutableListOf<Long>()
        var modeRequests = 0
        val repository = repository { url ->
            when (url) {
                StationEndpoints.currentTrack -> {
                    starts += testScheduler.currentTime
                    if (starts.size == 1) throw IOException()
                    publicTrack(2, testScheduler.currentTime)
                }
                StationEndpoints.broadcastMode -> { modeRequests++; "autodj" }
                else -> onlineStatus
            }
        }
        repository.startObserving()
        advanceTimeBy(30_000)
        runCurrent()
        assertEquals(listOf(0L, 30_000L), starts)
        assertEquals("Titel 2", repository.snapshot.value.track?.title)
        assertEquals(7, modeRequests)
    }

    @Test
    fun broadcastPauseDiscardsPendingTitleAndInactiveAppStopsPolling() = runTest {
        var paused = false
        var titleRequests = 0
        val repository = repository { url ->
            when (url) {
                StationEndpoints.currentTrack -> { titleRequests++; delay(6_000); publicTrack(titleRequests, testScheduler.currentTime) }
                StationEndpoints.broadcastMode -> "autodj"
                else -> if (paused) pausedStatus else onlineStatus
            }
        }
        repository.startObserving()
        advanceTimeBy(1_000)
        paused = true
        repository.refreshStatus()
        advanceTimeBy(20_000)
        assertEquals(StationStatus.PAUSED, repository.snapshot.value.status)
        assertNull(repository.snapshot.value.track)
        assertEquals(1, titleRequests)

        paused = false
        repository.refreshStatus()
        advanceTimeBy(7_001)
        assertTrue(titleRequests >= 2)
        assertEquals("Titel 2", repository.snapshot.value.track?.title)
        repository.stopObserving()
        val stoppedAt = titleRequests
        advanceTimeBy(40_000)
        assertEquals(stoppedAt, titleRequests)
    }

    private fun TestScope.repository(get: suspend (String) -> String) = DefaultStationRepository(
        http = TextHttpClient(get),
        nowMillis = { testScheduler.currentTime },
        scope = CoroutineScope(backgroundScope.coroutineContext + SupervisorJob(backgroundScope.coroutineContext[Job])),
        elapsedMillis = { testScheduler.currentTime },
    )

    private fun publicTrack(number: Int, updatedAt: Long) = """{"currentSong":"Titel $number","currentArtist":"Testinterpret","currentTrackOrigin":"autodj","currentTrackUpdatedAt":$updatedAt}"""

    private val onlineStatus = """{"streams":[{"id":1,"streampath":"/stream","serverurl":"https://mischwerk.spcast.eu","streamstatus":1,"backupstatus":0}],"totalstreams":1,"activestreams":1,"currentlisteners":12}"""
    private val pausedStatus = """{"streams":[],"totalstreams":0,"activestreams":0,"currentlisteners":0}"""
}
