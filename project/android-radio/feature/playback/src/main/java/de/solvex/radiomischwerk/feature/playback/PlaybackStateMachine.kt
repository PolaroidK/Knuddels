package de.solvex.radiomischwerk.feature.playback

import de.solvex.radiomischwerk.model.StationStatus
import de.solvex.radiomischwerk.model.PlaybackErrorCause
import de.solvex.radiomischwerk.model.PlaybackPhase

sealed interface PlaybackEvent {
    data class PlayRequested(val stationStatus: StationStatus) : PlaybackEvent
    data class PlayerPlayRequested(val stationStatus: StationStatus) : PlaybackEvent
    data class StationStatusChanged(val status: StationStatus) : PlaybackEvent
    data object StopRequested : PlaybackEvent
    data object PlayerReady : PlaybackEvent
    data object AudioStarted : PlaybackEvent
    data object AudioStopped : PlaybackEvent
    data object Buffering : PlaybackEvent
    data object ConnectionTimedOut : PlaybackEvent
    data object NetworkLossTimedOut : PlaybackEvent
    data object NetworkLost : PlaybackEvent
    data object NetworkAvailable : PlaybackEvent
    data object RetryDue : PlaybackEvent
    data object StreamFailed : PlaybackEvent
}

sealed interface PlaybackEffect {
    data object StartFreshStream : PlaybackEffect
    data object StopAndClear : PlaybackEffect
    data object SchedulePlaybackTimeout : PlaybackEffect
    data object CancelPlaybackTimeout : PlaybackEffect
    data object ScheduleNetworkLossTimeout : PlaybackEffect
    data object CancelNetworkLossTimeout : PlaybackEffect
    data class ScheduleRetry(val delayMillis: Long) : PlaybackEffect
    data object RefreshStationStatus : PlaybackEffect
}

data class PlaybackTransition(
    val state: PlaybackSnapshot,
    val effects: List<PlaybackEffect> = emptyList(),
)

object PlaybackStateMachine {
    fun reduce(state: PlaybackSnapshot, event: PlaybackEvent): PlaybackTransition = when (event) {
        is PlaybackEvent.PlayRequested -> start(state, event.stationStatus, fromPlayer = false)
        is PlaybackEvent.PlayerPlayRequested -> start(state, event.stationStatus, fromPlayer = true)
        is PlaybackEvent.StationStatusChanged -> if (event.status == StationStatus.PAUSED) {
            stop(state.copy(stationStatus = event.status))
        } else {
            PlaybackTransition(state.copy(stationStatus = event.status))
        }
        PlaybackEvent.StopRequested -> stop(state)
        PlaybackEvent.PlayerReady -> if (state.wantsPlayback && state.phase != PlaybackPhase.ERROR) {
            PlaybackTransition(state.copy(phase = PlaybackPhase.READY))
        } else {
            PlaybackTransition(state)
        }
        PlaybackEvent.AudioStarted -> if (state.wantsPlayback) {
            PlaybackTransition(
                state.copy(
                    phase = PlaybackPhase.PLAYING,
                    retryCount = 0,
                    networkLost = false,
                    retryScheduled = false,
                    errorCause = null,
                ),
                listOf(PlaybackEffect.CancelPlaybackTimeout, PlaybackEffect.CancelNetworkLossTimeout),
            )
        } else {
            PlaybackTransition(state)
        }
        PlaybackEvent.AudioStopped -> if (state.wantsPlayback && state.phase == PlaybackPhase.PLAYING) {
            PlaybackTransition(state.copy(phase = PlaybackPhase.READY))
        } else PlaybackTransition(state)
        PlaybackEvent.Buffering -> if (state.wantsPlayback && state.phase != PlaybackPhase.ERROR) {
            PlaybackTransition(
                state.copy(phase = PlaybackPhase.BUFFERING),
                buildList {
                    add(PlaybackEffect.RefreshStationStatus)
                    if (!state.networkLost) add(PlaybackEffect.SchedulePlaybackTimeout)
                },
            )
        } else {
            PlaybackTransition(state)
        }
        PlaybackEvent.ConnectionTimedOut -> if (state.wantsPlayback) {
            fail(state, PlaybackErrorCause.CONNECTION_TIMEOUT)
        } else {
            PlaybackTransition(state)
        }
        PlaybackEvent.NetworkLossTimedOut -> if (state.wantsPlayback && state.networkLost) {
            fail(state, PlaybackErrorCause.NETWORK_LOST)
        } else {
            PlaybackTransition(state)
        }
        PlaybackEvent.NetworkLost -> if (state.wantsPlayback && !state.networkLost) {
            PlaybackTransition(
                state.copy(
                    phase = PlaybackPhase.BUFFERING,
                    networkLost = true,
                    retryScheduled = false,
                ),
                listOf(
                    PlaybackEffect.CancelPlaybackTimeout,
                    PlaybackEffect.ScheduleNetworkLossTimeout,
                    PlaybackEffect.RefreshStationStatus,
                ),
            )
        } else {
            PlaybackTransition(state)
        }
        PlaybackEvent.NetworkAvailable -> if (state.wantsPlayback && state.networkLost && !state.retryScheduled) {
            scheduleRetry(state, cancelNetworkTimeout = true)
        } else {
            PlaybackTransition(state)
        }
        PlaybackEvent.RetryDue -> if (state.wantsPlayback && state.retryScheduled) {
            PlaybackTransition(
                state.copy(phase = PlaybackPhase.CONNECTING, retryScheduled = false),
                listOf(PlaybackEffect.StartFreshStream, PlaybackEffect.SchedulePlaybackTimeout),
            )
        } else {
            PlaybackTransition(state)
        }
        PlaybackEvent.StreamFailed -> if (state.wantsPlayback && state.networkLost && state.retryCount < PlaybackDefaults.maxNetworkRetries) {
            scheduleRetry(state, cancelNetworkTimeout = false)
        } else if (state.wantsPlayback) {
            fail(state, if (state.networkLost) PlaybackErrorCause.NETWORK_LOST else PlaybackErrorCause.STREAM_FAILURE)
        } else {
            PlaybackTransition(state)
        }
    }

    private fun start(
        state: PlaybackSnapshot,
        stationStatus: StationStatus,
        fromPlayer: Boolean,
    ): PlaybackTransition = if (stationStatus == StationStatus.PAUSED) {
        stop(state.copy(stationStatus = stationStatus))
    } else {
        PlaybackTransition(
            state.copy(
                phase = PlaybackPhase.CONNECTING,
                stationStatus = stationStatus,
                wantsPlayback = true,
                retryScheduled = false,
                errorCause = null,
            ),
            buildList {
                add(PlaybackEffect.CancelNetworkLossTimeout)
                if (!fromPlayer) add(PlaybackEffect.StartFreshStream)
                add(PlaybackEffect.SchedulePlaybackTimeout)
            },
        )
    }

    private fun stop(state: PlaybackSnapshot): PlaybackTransition = PlaybackTransition(
        state.copy(
            phase = PlaybackPhase.STOPPED,
            wantsPlayback = false,
            muted = false,
            networkLost = false,
            retryScheduled = false,
            errorCause = null,
        ),
        listOf(
            PlaybackEffect.CancelPlaybackTimeout,
            PlaybackEffect.CancelNetworkLossTimeout,
            PlaybackEffect.StopAndClear,
        ),
    )

    private fun scheduleRetry(state: PlaybackSnapshot, cancelNetworkTimeout: Boolean): PlaybackTransition {
        if (state.retryCount >= PlaybackDefaults.maxNetworkRetries) {
            return fail(state, PlaybackErrorCause.NETWORK_LOST)
        }
        val delay = 1_000L shl state.retryCount
        return PlaybackTransition(
            state.copy(
                phase = PlaybackPhase.CONNECTING,
                retryCount = state.retryCount + 1,
                retryScheduled = true,
            ),
            buildList {
                if (cancelNetworkTimeout) add(PlaybackEffect.CancelNetworkLossTimeout)
                add(PlaybackEffect.ScheduleRetry(delay))
            },
        )
    }

    private fun fail(state: PlaybackSnapshot, cause: PlaybackErrorCause): PlaybackTransition = PlaybackTransition(
        state.copy(
            phase = PlaybackPhase.ERROR,
            wantsPlayback = false,
            networkLost = false,
            retryScheduled = false,
            errorCause = cause,
        ),
        listOf(
            PlaybackEffect.CancelPlaybackTimeout,
            PlaybackEffect.CancelNetworkLossTimeout,
            PlaybackEffect.StopAndClear,
        ),
    )
}
