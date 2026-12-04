package de.solvex.radiomischwerk.funktionen.sender

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.BroadcastMode
import de.solvex.radiomischwerk.model.StationStatus
import de.solvex.radiomischwerk.model.TrackMetadata
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

class StationResponseParserTest {
    @Test
    fun `main stream online is recognized`() {
        assertEquals(StationStatus.ONLINE, StationResponseParser.status(statistics()))
    }

    @Test
    fun `active backup counts as online`() {
        val response = statistics(streamStatus = 0, backupStatus = 1, activeStreams = 1)
        assertEquals(StationStatus.ONLINE, StationResponseParser.status(response))
    }

    @Test
    fun `empty statistics mean a broadcast pause`() {
        val response = """{"streams":[],"totalstreams":0,"activestreams":0,"currentlisteners":0}"""
        assertEquals(StationStatus.PAUSED, StationResponseParser.status(response))
    }

    @Test
    fun `mismatched stream is rejected`() {
        assertEquals(StationStatus.UNKNOWN, StationResponseParser.status(statistics(path = "/stream256")))
    }

    @Test
    fun `foreign server is rejected`() {
        assertEquals(
            StationStatus.UNKNOWN,
            StationResponseParser.status(statistics(server = "https://other.spcast.eu")),
        )
    }

    @Test
    fun `contradictory active count is rejected`() {
        assertEquals(
            StationStatus.UNKNOWN,
            StationResponseParser.status(statistics(streamStatus = 1, activeStreams = 0)),
        )
    }

    @Test
    fun `duplicate stream identity is rejected`() {
        val duplicate = statistics().replace(
            "\"streams\":[{",
            "\"streams\":[{\"id\":1,\"streampath\":\"/stream\",\"serverurl\":\"https://mischwerk.spcast.eu\",\"streamstatus\":0,\"backupstatus\":0},{",
        ).replace("\"totalstreams\":1", "\"totalstreams\":2")
        assertEquals(StationStatus.UNKNOWN, StationResponseParser.status(duplicate))
    }

    @Test
    fun `malformed statistics are rejected`() {
        assertEquals(StationStatus.UNKNOWN, StationResponseParser.status("not-json"))
    }

    @Test
    fun `public current track requires a fresh encoder update`() {
        val now = 1_800_000_000_000L
        val response = """{"currentSong":"Feel Good Inc.","currentArtist":"Gorillaz","currentTrackOrigin":"autodj","currentTrackUpdatedAt":$now}"""
        assertEquals(TrackMetadata("Feel Good Inc.", "Gorillaz"), StationResponseParser.publicCurrentTrack(response, now))
        assertNull(StationResponseParser.publicCurrentTrack(response.replace("autodj", "offline"), now))
        assertNull(StationResponseParser.publicCurrentTrack(response.replace("$now", "${now - 6 * 60 * 60 * 1000L - 1}"), now))
    }

    @Test
    fun `broadcast mode only accepts the documented values`() {
        assertEquals(BroadcastMode.LIVE, StationResponseParser.broadcastMode("live\n"))
        assertEquals(BroadcastMode.AUTODJ, StationResponseParser.broadcastMode("autodj"))
        assertEquals(BroadcastMode.UNKNOWN, StationResponseParser.broadcastMode("LIVE"))
        assertEquals(BroadcastMode.UNKNOWN, StationResponseParser.broadcastMode("auto"))
    }

    private fun statistics(
        streamStatus: Int = 1,
        backupStatus: Int = 0,
        activeStreams: Int = if (streamStatus == 1 || backupStatus == 1) 1 else 0,
        path: String = "/stream",
        server: String = "https://mischwerk.spcast.eu",
    ) = """{"streams":[{"id":1,"streampath":"$path","serverurl":"$server","streamstatus":$streamStatus,"backupstatus":$backupStatus}],"totalstreams":1,"activestreams":$activeStreams,"currentlisteners":12}"""
}
