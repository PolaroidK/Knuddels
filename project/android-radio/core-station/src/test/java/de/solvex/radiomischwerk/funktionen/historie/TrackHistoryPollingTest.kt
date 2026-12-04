package de.solvex.radiomischwerk.funktionen.historie

import de.solvex.radiomischwerk.data.station.*
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class TrackHistoryPollingTest {
    @Test
    fun pollsOnlyWithVisibleScreenAndDoesNotDelayCurrentTitles() = runTest {
        val historyStarts = mutableListOf<Long>()
        var titles = 0
        val repository = repository { url ->
            when (url) {
                StationEndpoints.history -> {
                    historyStarts += testScheduler.currentTime
                    delay(2_000)
                    history
                }
                StationEndpoints.currentTrack -> {
                    titles++
                    """{"currentSong":"Titel $titles","currentArtist":"Band","currentTrackOrigin":"live","currentTrackUpdatedAt":${1_000_000L + testScheduler.currentTime}}"""
                }
                StationEndpoints.broadcastMode -> "autodj"
                else -> online
            }
        }
        repository.setPlaybackWanted(true)
        runCurrent()
        assertTrue(historyStarts.isEmpty())
        repository.setScreenVisible(true)
        advanceTimeBy(16_000)
        assertEquals(listOf(0L, 15_000L), historyStarts)
        assertTrue(repository.snapshot.value.track != null)
        assertEquals("Lied", repository.history.value.entries.single().track.title)
        repository.setScreenVisible(false)
        advanceTimeBy(30_000)
        assertEquals(2, historyStarts.size)
        assertTrue(titles > 4)
        repository.setScreenVisible(true)
        advanceTimeBy(2_001)
        assertEquals(3, historyStarts.size)
        assertFalse(repository.history.value.hasError)
    }

    @Test
    fun retainsSuccessfulDataOnFailureAndDiscardsResponsesAfterScreenClose() = runTest {
        var requests = 0
        val repository = repository { url ->
            when (url) {
                StationEndpoints.history -> {
                    requests++
                    when (requests) {
                        1 -> history
                        2 -> throw IOException()
                        else -> { delay(2_000); "[]" }
                    }
                }
                StationEndpoints.currentTrack -> """{"currentSong":null,"currentArtist":null,"currentTrackOrigin":"offline","currentTrackUpdatedAt":${1_000_000L + testScheduler.currentTime}}"""
                StationEndpoints.broadcastMode -> "autodj"
                else -> online
            }
        }
        repository.setScreenVisible(true)
        runCurrent()
        assertEquals(1, repository.history.value.entries.size)
        advanceTimeBy(15_001)
        assertTrue(repository.history.value.hasError)
        assertEquals(1, repository.history.value.entries.size)
        advanceTimeBy(30_000)
        repository.setScreenVisible(false)
        advanceTimeBy(5_000)
        assertEquals(1, repository.history.value.entries.size)
        repository.setScreenVisible(true)
        advanceTimeBy(2_001)
        assertFalse(repository.history.value.hasError)
        assertTrue(repository.history.value.entries.isEmpty())
        assertFalse(repository.history.value.isLoading)
    }

    private fun TestScope.repository(get: suspend (String) -> String) = DefaultStationRepository(
        http = TextHttpClient(get),
        nowMillis = { 1_000_000L + testScheduler.currentTime },
        elapsedMillis = { testScheduler.currentTime },
        scope = CoroutineScope(backgroundScope.coroutineContext + SupervisorJob(backgroundScope.coroutineContext[Job])),
    )

    private val history = """[{"timestamp":100,"metadata":{"song":"Band - Lied"}}]"""
    private val online = """{"streams":[{"id":1,"streampath":"/stream","serverurl":"https://mischwerk.spcast.eu","streamstatus":1,"backupstatus":0}],"totalstreams":1,"activestreams":1,"currentlisteners":12}"""
}
