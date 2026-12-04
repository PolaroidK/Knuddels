package de.solvex.radiomischwerk.funktionen.wiedergabe

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.*
import org.junit.Test

class SleepTimerTest {
    @Test fun supportedDurationsHaveFixedMonotoneDeadlinesAndNeverRestartOnRestore() {
        for (minutes in SleepTimer.minutes) {
            val timer = SleepTimer.start(minutes, 1000, 7, true)
            assertEquals(1000L + minutes * 60_000L, timer.elapsedMillis)
            assertEquals(timer, SleepTimer.restore(timer, 20_000, 7))
            assertEquals(minutes, SleepTimer.state(timer, 20_000)!!.durationMinutes)
            assertNull(SleepTimer.restore(timer, timer.elapsedMillis, 7))
            assertNull(SleepTimer.restore(timer, 0, 8))
            assertNull(SleepTimer.restore(timer, 0, -1))
        }
        assertThrows(IllegalArgumentException::class.java) { SleepTimer.start(5, 0, 1, false) }
    }
    @Test fun fadeIsTemporaryAndIndependentOfTheSavedUserVolume() {
        val timer = SleepTimer.start(15, 0, 1, true)
        assertEquals(1f, SleepTimer.gain(timer, 889_000), 0f)
        assertEquals(.5f, SleepTimer.gain(timer, 895_000), .001f)
        assertEquals(0f, SleepTimer.gain(timer, 900_000), 0f)
        assertEquals(1f, SleepTimer.gain(null, 900_000), 0f)
        assertEquals(1f, SleepTimer.gain(timer.copy(fadeOut = false), 899_999), 0f)
        assertEquals(5L, SleepTimer.state(timer, 895_001)!!.remainingSeconds)
    }
}
