package de.solvex.radiomischwerk.funktionen.wiedergabe

import de.solvex.radiomischwerk.feature.playback.*
import de.solvex.radiomischwerk.model.SleepTimerDeadline
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.cancel
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SleepTimerControllerTest {
    private val scope = TestScope()
    private val store = object : SleepTimerStore {
        var saved: SleepTimerDeadline? = null
        var saves = 0
        override fun load() = saved
        override fun save(deadline: SleepTimerDeadline?) { saved = deadline; saves++ }
    }
    private var boot = 7
    private var ticks = 0
    private var publishedChanges = 0
    private var expired = 0
    private lateinit var controller: SleepTimerController

    private fun create() = SleepTimerController(store, { scope.testScheduler.currentTime }, { boot }, scope,
        object : SleepTimerController.Listener {
            override fun onTimerTick(displayChanged: Boolean) { ticks++; if (displayChanged) publishedChanges++ }
            override fun onTimerExpired() { expired++; controller.clear() }
        }).also { controller = it }

    @After fun tearDown() = scope.cancel()

    @Test fun configurePersistsDeadlineAndShowsRemainingTime() {
        create().configure(15, fadeOut = false)
        scope.runCurrent()
        assertEquals(SleepTimerDeadline(15 * 60_000L, 7, false, 15), store.saved)
        assertEquals(900L, controller.state?.remainingSeconds)
        assertEquals(1f, controller.gain, 0f)
        assertFalse(controller.isExpired)
    }

    @Test fun ticksPublishOnlyChangedDisplayAndExpireExactlyOnce() {
        create().configure(15, fadeOut = false)
        scope.runCurrent()
        scope.advanceTimeBy(1_000)
        scope.runCurrent()
        assertEquals(3, ticks)
        assertEquals(1, publishedChanges)
        scope.advanceTimeBy(15 * 60_000L)
        scope.runCurrent()
        assertEquals(1, expired)
        assertNull(controller.state)
        assertNull(store.saved)
    }

    @Test fun fadeOutLowersGainDuringLastTenSecondsWithFasterTicks() {
        create().configure(15, fadeOut = true)
        scope.advanceTimeBy(15 * 60_000L - 5_000L)
        scope.runCurrent()
        assertEquals(0.5f, controller.gain, 0.02f)
        assertTrue(controller.state?.fading == true)
        val before = ticks
        scope.advanceTimeBy(500)
        scope.runCurrent()
        assertEquals(5, ticks - before)
    }

    @Test fun restoreAcceptsOnlyDeadlineOfSameBoot() {
        store.saved = SleepTimerDeadline(30 * 60_000L, 7, true, 30)
        create().restore()
        scope.runCurrent()
        assertEquals(1800L, controller.state?.remainingSeconds)
        assertEquals(1, publishedChanges)
        controller.clear()

        boot = 8
        store.saved = SleepTimerDeadline(30 * 60_000L, 7, true, 30)
        create().restore()
        scope.runCurrent()
        assertNull(controller.state)
        assertNull(store.saved)
    }

    @Test fun offClearsTimerAndStoredDeadline() {
        create().configure(60, fadeOut = false)
        controller.configure(null, fadeOut = false)
        scope.advanceTimeBy(120 * 60_000L)
        scope.runCurrent()
        assertNull(controller.state)
        assertNull(store.saved)
        assertEquals(0, expired)
    }
}
