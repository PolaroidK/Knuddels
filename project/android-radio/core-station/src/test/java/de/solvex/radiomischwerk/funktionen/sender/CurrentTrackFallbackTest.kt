package de.solvex.radiomischwerk.funktionen.sender

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.TrackMetadata
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CurrentTrackFallbackTest {
    @Test fun missingProjectionUsesCurrentStreamAndKeepsFurtherHyphensInTitle() = runTest {
        val repository = repository { url -> response(url, emptyProjection) }
        repository.startObserving()
        runCurrent()
        assertEquals(TrackMetadata("Abendlicht - Live", "Beispielband"), repository.snapshot.value.track)
    }

    @Test fun publicHttpFailureStillUsesAvailableStreamData() = runTest {
        val repository = repository { url ->
            if (url == StationEndpoints.currentTrack) throw IOException("Projektionsabruf nicht erreichbar")
            response(url, emptyProjection)
        }
        repository.startObserving()
        runCurrent()
        assertEquals("Abendlicht - Live", repository.snapshot.value.track?.title)
    }

    @Test fun freshOfflineProjectionIsNotOverriddenByStreamData() = runTest {
        val offline = """{"currentSong":null,"currentArtist":null,"currentTrackOrigin":"offline","currentTrackUpdatedAt":1000000}"""
        val repository = repository { url -> response(url, offline) }
        repository.startObserving()
        runCurrent()
        assertNull(repository.snapshot.value.track)
    }

    @Test fun freshPublicEncoderProjectionHasPriorityOverStreamText() = runTest {
        val projection = """{"currentSong":"Encodertitel","currentArtist":"Studio","currentTrackOrigin":"live","currentTrackUpdatedAt":1000000}"""
        val repository = repository { url -> response(url, projection) }
        repository.startObserving()
        runCurrent()
        assertEquals(TrackMetadata("Encodertitel", "Studio"), repository.snapshot.value.track)
    }

    @Test fun streamMetadataRejectsForeignStreamsAndControlCharacters() {
        assertThrows(IllegalArgumentException::class.java) {
            StationResponseParser.currentStreamTrack(stream.replace("/stream", "/stream256"))
        }
        assertThrows(IllegalArgumentException::class.java) {
            StationResponseParser.currentStreamTrack(stream.replace("Abendlicht - Live", "Abendlicht\\nLive"))
        }
    }

    private fun TestScope.repository(get: suspend (String) -> String) =
        DefaultStationRepository(
            http = TextHttpClient(get),
            nowMillis = { 1_000_000L + testScheduler.currentTime },
            scope = CoroutineScope(backgroundScope.coroutineContext + SupervisorJob(backgroundScope.coroutineContext[Job])),
            elapsedMillis = { testScheduler.currentTime },
        )

    private fun response(url: String, projection: String): String = when (url) {
        StationEndpoints.currentTrack -> projection
        StationEndpoints.status -> stream
        StationEndpoints.broadcastMode -> "autodj"
        StationEndpoints.history -> "[]"
        else -> error("Unerwartete Testadresse")
    }

    private val emptyProjection = """{"currentSong":null,"currentArtist":null,"currentTrackUpdatedAt":0}"""
    private val stream = """{"streams":[{"id":1,"streampath":"/stream","serverurl":"https://mischwerk.spcast.eu","streamstatus":1,"backupstatus":0,"servertitle":"MischWerk","songtitle":"Beispielband - Abendlicht - Live"}],"totalstreams":1,"activestreams":1,"currentlisteners":0}"""
}
