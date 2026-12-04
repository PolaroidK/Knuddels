package de.solvex.radiomischwerk.funktionen.wiedergabe

import de.solvex.radiomischwerk.feature.playback.*
import de.solvex.radiomischwerk.model.BroadcastMode
import de.solvex.radiomischwerk.model.StationSnapshot
import de.solvex.radiomischwerk.model.StationStatus
import de.solvex.radiomischwerk.model.TrackHistoryEntry
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import de.solvex.radiomischwerk.model.TrackMetadata
import org.junit.Assert.assertEquals
import org.junit.Test

class PlayerUiModelTest {
    @Test
    fun `only confirmed autoDJ supplies the independent moderation fallback`() {
        for (mode in BroadcastMode.entries) {
            val model = playerUiModel(
                station = StationSnapshot(mode = mode, modeUpdatedAtEpochMillis = 100_000L),
                playback = PlaybackSnapshot(), showPermissionHint = false, history = TrackHistorySnapshot(),
            )
            assertEquals(if (mode == BroadcastMode.AUTODJ) 100_000L else null, model.autoDjUpdatedAtEpochMillis)
        }
    }
    @Test
    fun `default playback has full app gain and leaves device volume to Android`() {
        assertEquals(1f, PlaybackDefaults.initialVolume, 0f)
        assertEquals(1f, PlaybackSnapshot().volume, 0f)
        assertEquals(1f, de.solvex.radiomischwerk.model.PlayerUiModel(
            de.solvex.radiomischwerk.model.PlayerDisplayStatus.GESTOPPT).volume, 0f)
    }
    @Test
    fun `newer encoder title remains current when later history refresh is older`() {
        val encoderTrack = TrackMetadata("Neuester Encoder-Titel", "Aktuelle Band")
        val oldHistoryTrack = TrackMetadata("Verspäteter Historieneintrag", "Vorherige Band")
        val history = TrackHistorySnapshot(
            entries = listOf(TrackHistoryEntry(1_800_000_000, oldHistoryTrack)),
            isLoading = false,
            updatedAtEpochMillis = 1_800_000_000_000,
        )

        val model = playerUiModel(
            station = StationSnapshot(
                status = StationStatus.ONLINE,
                mode = BroadcastMode.LIVE,
                track = encoderTrack,
                updatedAtEpochMillis = 1_800_000_000_000,
            ),
            playback = PlaybackSnapshot(),
            showPermissionHint = false,
            history = history,
        )

        assertEquals(encoderTrack, model.track)
        assertEquals(history, model.history)
    }
}
