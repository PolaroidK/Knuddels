package de.solvex.radiomischwerk.feature.playback

import de.solvex.radiomischwerk.data.station.StationRepository

interface PlaybackServiceDependencies {
    val stationRepository: StationRepository
    val playbackStreamUri: String get() = PlaybackDefaults.streamUrl
    val playbackMilestones: ((PlaybackMilestone, Long) -> Unit)? get() = null
    val sleepTimerElapsedRealtime: (() -> Long)? get() = null
}

/** Optionale lokale Messpunkte; ohne Beobachter werden weder Daten gespeichert noch protokolliert. */
enum class PlaybackMilestone { LOAD_STARTED, NETWORK_PLATFORM, NETWORK_DEFAULT, HTTP_CONNECTING, HTTP_READY, AUDIO_BYTES, FORMAT_AVAILABLE, DECODER_READY, AUDIO_OUTPUT, AUDIO_UNDERRUN, HTTP_CLOSED }
