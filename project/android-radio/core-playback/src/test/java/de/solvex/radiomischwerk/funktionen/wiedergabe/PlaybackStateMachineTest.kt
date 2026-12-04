package de.solvex.radiomischwerk.funktionen.wiedergabe

import de.solvex.radiomischwerk.feature.playback.*
import de.solvex.radiomischwerk.model.StationStatus
import de.solvex.radiomischwerk.model.PlaybackErrorCause
import de.solvex.radiomischwerk.model.PlaybackPhase
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlaybackStateMachineTest {
    @Test
    fun playRequestStartsFreshStreamAndWantsPlayback() {
        val transition = reduce(PlaybackEvent.PlayRequested(StationStatus.ONLINE))

        assertEquals(PlaybackPhase.CONNECTING, transition.state.phase)
        assertTrue(transition.state.wantsPlayback)
        assertTrue(transition.effects.contains(PlaybackEffect.StartFreshStream))
        assertTrue(transition.effects.contains(PlaybackEffect.SchedulePlaybackTimeout))
    }

    @Test
    fun stationSendepauseStopsAndClearsTheStream() {
        val transition = reduce(
            PlaybackEvent.StationStatusChanged(StationStatus.PAUSED),
            playingState(),
        )

        assertEquals(PlaybackPhase.STOPPED, transition.state.phase)
        assertFalse(transition.state.wantsPlayback)
        assertTrue(transition.effects.contains(PlaybackEffect.StopAndClear))
    }

    @Test
    fun explicitStopStopsAndClearsTheStream() {
        val transition = reduce(PlaybackEvent.StopRequested, playingState())

        assertEquals(PlaybackPhase.STOPPED, transition.state.phase)
        assertFalse(transition.state.wantsPlayback)
        assertTrue(transition.effects.contains(PlaybackEffect.StopAndClear))
        assertTrue(transition.effects.contains(PlaybackEffect.CancelPlaybackTimeout))
        assertTrue(transition.effects.contains(PlaybackEffect.CancelNetworkLossTimeout))
    }

    @Test
    fun preparedSessionResumeIsAcceptedWithoutPreparingAnotherStream() {
        val transition = reduce(PlaybackEvent.PlayerPlayRequested(StationStatus.ONLINE))

        assertEquals(PlaybackPhase.CONNECTING, transition.state.phase)
        assertTrue(transition.state.wantsPlayback)
        assertFalse(transition.effects.contains(PlaybackEffect.StartFreshStream))
        assertTrue(transition.effects.contains(PlaybackEffect.SchedulePlaybackTimeout))
    }

    @Test
    fun actualAudioLossImmediatelyRemovesPlayingWithoutOverwritingBufferingOrStop() {
        val waiting = reduce(PlaybackEvent.AudioStopped, playingState()).state
        assertEquals(PlaybackPhase.READY, waiting.phase)
        assertTrue(waiting.wantsPlayback)
        assertEquals(PlaybackPhase.PLAYING, reduce(PlaybackEvent.AudioStarted, waiting).state.phase)
        val buffering = reduce(PlaybackEvent.Buffering, playingState()).state
        assertEquals(buffering, reduce(PlaybackEvent.AudioStopped, buffering).state)
        val stopped = reduce(PlaybackEvent.StopRequested, playingState()).state
        assertEquals(stopped, reduce(PlaybackEvent.AudioStopped, stopped).state)
    }

    @Test
    fun actualAudioStartsLiveAndResetsRetryState() {
        val state = playingState().copy(retryCount = 3, networkLost = true, retryScheduled = true)
        val transition = reduce(PlaybackEvent.AudioStarted, state)

        assertEquals(PlaybackPhase.PLAYING, transition.state.phase)
        assertEquals(0, transition.state.retryCount)
        assertFalse(transition.state.networkLost)
        assertFalse(transition.state.retryScheduled)
        assertTrue(transition.effects.contains(PlaybackEffect.CancelPlaybackTimeout))
        assertTrue(transition.effects.contains(PlaybackEffect.CancelNetworkLossTimeout))
    }

    @Test
    fun bufferingAndReadyRemainSeparateFromActualAudio() {
        val buffering = reduce(PlaybackEvent.Buffering, playingState())
        assertEquals(PlaybackPhase.BUFFERING, buffering.state.phase)
        assertTrue(buffering.effects.contains(PlaybackEffect.RefreshStationStatus))
        assertTrue(buffering.effects.contains(PlaybackEffect.SchedulePlaybackTimeout))

        val ready = reduce(PlaybackEvent.PlayerReady, buffering.state)
        assertEquals(PlaybackPhase.READY, ready.state.phase)
        assertTrue(ready.state.wantsPlayback)
    }

    @Test
    fun connectionTimeoutStopsPlaybackWithTypedCause() {
        val transition = reduce(PlaybackEvent.ConnectionTimedOut, connectingState())

        assertEquals(PlaybackPhase.ERROR, transition.state.phase)
        assertEquals(PlaybackErrorCause.CONNECTION_TIMEOUT, transition.state.errorCause)
        assertFalse(transition.state.wantsPlayback)
        assertTrue(transition.effects.contains(PlaybackEffect.StopAndClear))
    }

    @Test
    fun networkLossHasItsOwnTwentySecondTimeoutAndDoesNotUseConnectionTimeout() {
        val transition = reduce(PlaybackEvent.NetworkLost, playingState())

        assertTrue(transition.state.networkLost)
        assertEquals(PlaybackPhase.BUFFERING, transition.state.phase)
        assertTrue(transition.effects.contains(PlaybackEffect.ScheduleNetworkLossTimeout))
        assertTrue(transition.effects.contains(PlaybackEffect.CancelPlaybackTimeout))
        assertFalse(transition.effects.contains(PlaybackEffect.SchedulePlaybackTimeout))

        val timedOut = reduce(PlaybackEvent.NetworkLossTimedOut, transition.state)
        assertEquals(PlaybackPhase.ERROR, timedOut.state.phase)
        assertEquals(PlaybackErrorCause.NETWORK_LOST, timedOut.state.errorCause)
    }

    @Test
    fun recoveredNetworkUsesExponentialBackoffAndOnlyThreeRetries() {
        var state = reduce(PlaybackEvent.NetworkLost, playingState()).state

        val firstRetry = reduce(PlaybackEvent.NetworkAvailable, state)
        assertEquals(1, firstRetry.state.retryCount)
        assertEquals(listOf(PlaybackEffect.CancelNetworkLossTimeout, PlaybackEffect.ScheduleRetry(1_000)), firstRetry.effects)
        state = firstRetry.state

        val duplicateAvailability = reduce(PlaybackEvent.NetworkAvailable, state)
        assertEquals(state, duplicateAvailability.state)
        assertTrue(duplicateAvailability.effects.isEmpty())

        state = reduce(PlaybackEvent.RetryDue, state).state
        assertTrue(reduce(PlaybackEvent.RetryDue, state).effects.isEmpty())
        val secondRetry = reduce(PlaybackEvent.StreamFailed, state)
        assertEquals(2, secondRetry.state.retryCount)
        assertTrue(secondRetry.effects.contains(PlaybackEffect.ScheduleRetry(2_000)))

        state = reduce(PlaybackEvent.RetryDue, secondRetry.state).state
        val thirdRetry = reduce(PlaybackEvent.StreamFailed, state)
        assertEquals(3, thirdRetry.state.retryCount)
        assertTrue(thirdRetry.effects.contains(PlaybackEffect.ScheduleRetry(4_000)))

        state = reduce(PlaybackEvent.RetryDue, thirdRetry.state).state
        val exhausted = reduce(PlaybackEvent.StreamFailed, state)
        assertEquals(PlaybackPhase.ERROR, exhausted.state.phase)
        assertEquals(PlaybackErrorCause.NETWORK_LOST, exhausted.state.errorCause)
        assertFalse(exhausted.state.wantsPlayback)
    }

    @Test
    fun eventsAfterStopCannotRestartOrChangePhase() {
        val stopped = reduce(PlaybackEvent.StopRequested, playingState()).state

        assertEquals(stopped, reduce(PlaybackEvent.AudioStarted, stopped).state)
        assertEquals(stopped, reduce(PlaybackEvent.NetworkAvailable, stopped).state)
        assertEquals(stopped, reduce(PlaybackEvent.ConnectionTimedOut, stopped).state)
    }

    private fun reduce(event: PlaybackEvent, state: PlaybackSnapshot = PlaybackSnapshot()) =
        PlaybackStateMachine.reduce(state, event)

    private fun connectingState() = reduce(PlaybackEvent.PlayRequested(StationStatus.ONLINE)).state

    private fun playingState() = reduce(PlaybackEvent.AudioStarted, connectingState()).state
}
