package de.solvex.radiomischwerk.funktionen.wiedergabe

import de.solvex.radiomischwerk.feature.playback.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PlaybackCommandsTest {
    @Test fun wireNamesStayUnchanged() {
        assertEquals("de.solvex.radiomischwerk.SLEEP_TIMER", PlaybackCommands.TIMER_ACTION)
        assertEquals("minutes", PlaybackCommands.KEY_TIMER_MINUTES)
        assertEquals("fadeOut", PlaybackCommands.KEY_TIMER_FADE_OUT)
    }

    @Test fun onlyOfferedDurationsAndOffAreAccepted() {
        assertEquals(PlaybackCommands.TimerRequest(null, true), PlaybackCommands.timerRequest(0, true))
        listOf(15, 30, 60).forEach { assertEquals(PlaybackCommands.TimerRequest(it, false), PlaybackCommands.timerRequest(it, false)) }
        listOf(-1, 1, 45, 61).forEach { assertNull(PlaybackCommands.timerRequest(it, false)) }
    }
}
