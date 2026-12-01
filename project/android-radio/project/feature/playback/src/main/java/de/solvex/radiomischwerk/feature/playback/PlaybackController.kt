package de.solvex.radiomischwerk.feature.playback

import de.solvex.radiomischwerk.model.PlaybackErrorCause
import de.solvex.radiomischwerk.model.PlaybackPhase
import de.solvex.radiomischwerk.model.StationStatus
import de.solvex.radiomischwerk.model.TrackMetadata
import kotlinx.coroutines.flow.StateFlow

data class PlaybackSnapshot(
    val phase: PlaybackPhase = PlaybackPhase.STOPPED,
    val track: TrackMetadata? = null,
    val volume: Float = PlaybackDefaults.initialVolume,
    val muted: Boolean = false,
    val wantsPlayback: Boolean = false,
    val stationStatus: StationStatus = StationStatus.UNKNOWN,
    val retryCount: Int = 0,
    val retryScheduled: Boolean = false,
    val networkLost: Boolean = false,
    val errorCause: PlaybackErrorCause? = null,
    val sleepTimer: de.solvex.radiomischwerk.model.SleepTimerState? = null,
)

object PlaybackDefaults {
    const val initialVolume = 1f
    // Starten, sobald die Decoder abspielbare Audiodaten liefern; Nachpuffern bleibt separat abgesichert.
    const val startupBufferMillis = 0
    const val audioOutputBufferMicros = 100_000
    const val streamUrl = "https://mischwerk.sp.radio.fm/stream"
    const val connectionTimeoutMillis = 20_000L
    const val networkLossTimeoutMillis = 20_000L
    const val maxNetworkRetries = 3
}

interface PlaybackController {
    val snapshot: StateFlow<PlaybackSnapshot>

    fun play()

    fun stop()

    fun setVolume(volume: Float)

    fun toggleMute()
    fun setSleepTimer(minutes: Int?, fadeOut: Boolean = false) = Unit
}
