package de.solvex.radiomischwerk.model

enum class StationStatus { ONLINE, PAUSED, UNKNOWN }

enum class BroadcastMode { LIVE, AUTODJ, UNKNOWN }

enum class PlaybackPhase { STOPPED, READY, CONNECTING, PLAYING, BUFFERING, ERROR }

enum class PlaybackErrorCause { CONNECTION_TIMEOUT, NETWORK_LOST, STREAM_FAILURE }

enum class BroadcastHeadingKind { AUTODJ, LIVE, MODERATOR, TOPIC, DEFAULT }

data class BroadcastHeading(
    val kind: BroadcastHeadingKind,
    val value: String? = null,
)

fun broadcastHeading(topic: String?, mode: BroadcastMode, moderatorNick: String?): BroadcastHeading = when (mode) {
    BroadcastMode.LIVE -> moderatorNick?.trim()?.takeIf(String::isNotEmpty)
        ?.let { BroadcastHeading(BroadcastHeadingKind.MODERATOR, it) }
        ?: BroadcastHeading(BroadcastHeadingKind.LIVE)
    BroadcastMode.AUTODJ -> BroadcastHeading(BroadcastHeadingKind.AUTODJ)
    BroadcastMode.UNKNOWN -> topic?.trim()?.takeIf(String::isNotEmpty)
        ?.let { BroadcastHeading(BroadcastHeadingKind.TOPIC, it) }
        ?: BroadcastHeading(BroadcastHeadingKind.DEFAULT)
}

enum class PlayerDisplayStatus {
    VERBINDE,
    IN_VORBEREITUNG,
    SENDEPAUSE,
    LIVE,
    VERBINDEN,
    PRUEFT,
    STREAMFEHLER,
    GETRENNT,
    STATUS_UNBEKANNT,
    GESTOPPT,
    BEREIT,
}

data class PlayerUiModel(
    val displayStatus: PlayerDisplayStatus,
    val wantsPlayback: Boolean = false,
    val broadcastHeading: BroadcastHeading = BroadcastHeading(BroadcastHeadingKind.DEFAULT),
    val errorCause: PlaybackErrorCause? = null,
    val track: TrackMetadata? = null,
    val volume: Float = 1f,
    val muted: Boolean = false,
    val showNotificationPermissionHint: Boolean = false,
    val history: TrackHistorySnapshot = TrackHistorySnapshot(),
    val sleepTimer: SleepTimerState? = null,
    val autoDjUpdatedAtEpochMillis: Long? = null,
)

object PlayerDisplayStatusMapper {
    fun map(
        stationStatus: StationStatus,
        hasStationUpdate: Boolean,
        playbackPhase: PlaybackPhase,
        networkLost: Boolean = false,
    ): PlayerDisplayStatus = when {
        stationStatus == StationStatus.PAUSED -> PlayerDisplayStatus.SENDEPAUSE
        playbackPhase == PlaybackPhase.PLAYING -> PlayerDisplayStatus.LIVE
        playbackPhase == PlaybackPhase.CONNECTING -> PlayerDisplayStatus.VERBINDE
        playbackPhase == PlaybackPhase.READY -> PlayerDisplayStatus.IN_VORBEREITUNG
        networkLost -> PlayerDisplayStatus.GETRENNT
        playbackPhase == PlaybackPhase.BUFFERING -> PlayerDisplayStatus.VERBINDEN
        playbackPhase == PlaybackPhase.ERROR -> PlayerDisplayStatus.STREAMFEHLER
        !hasStationUpdate -> PlayerDisplayStatus.PRUEFT
        stationStatus == StationStatus.UNKNOWN -> PlayerDisplayStatus.STATUS_UNBEKANNT
        playbackPhase == PlaybackPhase.STOPPED -> PlayerDisplayStatus.GESTOPPT
        else -> PlayerDisplayStatus.BEREIT
    }
}

data class TrackMetadata(
    val title: String,
    val artist: String,
)

data class TrackHistoryEntry(
    val timestampEpochSeconds: Long,
    val track: TrackMetadata,
)

data class TrackHistorySnapshot(
    val entries: List<TrackHistoryEntry> = emptyList(),
    val isLoading: Boolean = true,
    val hasError: Boolean = false,
    val updatedAtEpochMillis: Long? = null,
)

data class StationSnapshot(
    val status: StationStatus = StationStatus.UNKNOWN,
    val mode: BroadcastMode = BroadcastMode.UNKNOWN,
    val track: TrackMetadata? = null,
    val updatedAtEpochMillis: Long? = null,
    val modeUpdatedAtEpochMillis: Long? = null,
)

enum class WishState { PENDING, RECEIVED, QUEUED, PREPARING, PLAYING, DONE, DISCARDED }

data class WishStatus(
    val state: WishState,
    val position: Int? = null,
    val deliveryDeadlineEpochMillis: Long? = null,
)

/** Ein zusammengehöriger eigener Vorgang für Player und Formular; keine zusätzliche Queue. */
data class TrackedWish(val submissionId: String, val text: String, val status: WishStatus)

enum class TickerDirection { LEFT, RIGHT }

data class RadioTicker(
    val text: String,
    val enabled: Boolean = true,
    val speed: Int = 48,
    val direction: TickerDirection = TickerDirection.LEFT,
)

data class WishboxStatus(
    val wishboxOpen: Boolean,
    val onAir: Boolean,
    val moderatorNick: String? = null,
    val topic: String? = null,
    val updatedAtEpochMillis: Long,
    val serverTimeEpochMillis: Long,
    val ticker: RadioTicker? = null,
    val validUntilEpochMillis: Long? = null,
)

data class WishSubmission(
    val submissionId: String,
    val text: String,
    val displayName: String?,
)

data class WishReceipt(
    val accepted: Boolean,
    val message: String,
    val submissionId: String? = null,
    val status: WishStatus = WishStatus(WishState.RECEIVED),
)
