package de.solvex.radiomischwerk.funktionen.wiedergabe

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.assertEquals
import org.junit.Test

class PlayerDisplayStatusMapperTest {
    @Test
    fun mapsEachPlaybackPhaseToItsPresentationStatus() {
        val expected = mapOf(
            PlaybackPhase.CONNECTING to PlayerDisplayStatus.VERBINDE,
            PlaybackPhase.READY to PlayerDisplayStatus.IN_VORBEREITUNG,
            PlaybackPhase.PLAYING to PlayerDisplayStatus.LIVE,
            PlaybackPhase.BUFFERING to PlayerDisplayStatus.VERBINDEN,
            PlaybackPhase.ERROR to PlayerDisplayStatus.STREAMFEHLER,
            PlaybackPhase.STOPPED to PlayerDisplayStatus.GESTOPPT,
        )

        expected.forEach { (phase, status) ->
            assertEquals(status, PlayerDisplayStatusMapper.map(StationStatus.ONLINE, true, phase))
        }
    }

    @Test
    fun stationPauseAndNetworkLossTakePriority() {
        assertEquals(
            PlayerDisplayStatus.SENDEPAUSE,
            PlayerDisplayStatusMapper.map(StationStatus.PAUSED, true, PlaybackPhase.PLAYING),
        )
        assertEquals(
            PlayerDisplayStatus.GETRENNT,
            PlayerDisplayStatusMapper.map(StationStatus.ONLINE, true, PlaybackPhase.BUFFERING, networkLost = true),
        )
    }

    @Test
    fun unknownStationStatusDependsOnWhetherItWasChecked() {
        assertEquals(
            PlayerDisplayStatus.PRUEFT,
            PlayerDisplayStatusMapper.map(StationStatus.UNKNOWN, false, PlaybackPhase.STOPPED),
        )
        assertEquals(
            PlayerDisplayStatus.STATUS_UNBEKANNT,
            PlayerDisplayStatusMapper.map(StationStatus.UNKNOWN, true, PlaybackPhase.STOPPED),
        )
    }
}
