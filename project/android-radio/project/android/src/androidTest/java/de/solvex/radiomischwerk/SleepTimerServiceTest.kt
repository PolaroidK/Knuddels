package de.solvex.radiomischwerk

import android.content.ComponentName
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.test.platform.app.InstrumentationRegistry
import com.google.common.util.concurrent.ListenableFuture
import de.solvex.radiomischwerk.feature.playback.*
import de.solvex.radiomischwerk.model.PlaybackPhase
import java.util.concurrent.TimeUnit
import org.junit.*
import org.junit.Assert.*

@androidx.media3.common.util.UnstableApi
class SleepTimerServiceTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val app get() = instrumentation.targetContext.applicationContext as PlaybackTestApplication
    private lateinit var session: MediaController
    private lateinit var observer: PlaybackServiceController
    @Before fun connect() {
        app.timerTestNow = android.os.SystemClock.elapsedRealtime()
        lateinit var future: ListenableFuture<MediaController>
        instrumentation.runOnMainSync {
            observer = PlaybackServiceController(instrumentation.targetContext)
            future = MediaController.Builder(instrumentation.targetContext, SessionToken(instrumentation.targetContext,
                ComponentName(instrumentation.targetContext, RadioPlaybackService::class.java))).buildAsync()
        }
        session = future.get(10, TimeUnit.SECONDS)
        instrumentation.runOnMainSync { session.pause() }
        compose.waitUntil(5000) { observer.snapshot.value.sleepTimer == null }
    }
    @After fun release() {
        instrumentation.runOnMainSync { session.pause(); session.release(); observer.release() }
        app.timerTestNow = null
    }
    @Test fun allThreeDurationsExpireInTheBackgroundAndFullyDisconnect() {
        for (minutes in listOf(15,30,60)) {
            instrumentation.runOnMainSync { session.play(); observer.setSleepTimer(minutes, false) }
            compose.waitUntil(10000) { observer.snapshot.value.phase == PlaybackPhase.PLAYING && observer.snapshot.value.sleepTimer?.durationMinutes == minutes }
            val deadline = observer.snapshot.value.sleepTimer!!.deadlineElapsedMillis
            compose.activityRule.scenario.moveToState(androidx.lifecycle.Lifecycle.State.CREATED)
            app.timerTestNow = deadline + 1
            compose.waitUntil(5000) {
                var empty = false
                instrumentation.runOnMainSync { empty = !session.isPlaying && !session.playWhenReady && session.mediaItemCount == 0 }
                empty && observer.snapshot.value.phase == PlaybackPhase.STOPPED && observer.snapshot.value.sleepTimer == null
            }
            compose.activityRule.scenario.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED)
        }
    }
    @Test fun fadePreservesManualVolumeAndCancelRestoresItWithoutStoppingPlayback() {
        instrumentation.runOnMainSync { session.play(); observer.setVolume(.8f); observer.setSleepTimer(15, true) }
        compose.waitUntil(10000) { observer.snapshot.value.phase == PlaybackPhase.PLAYING && observer.snapshot.value.sleepTimer != null }
        val deadline = observer.snapshot.value.sleepTimer!!.deadlineElapsedMillis
        app.timerTestNow = deadline - 5000
        compose.waitUntil(5000) { observer.snapshot.value.sleepTimer?.fading == true }
        var volume = 0f
        instrumentation.runOnMainSync { volume = session.volume }
        assertEquals(.4f,volume,.015f)
        assertEquals(.8f,observer.snapshot.value.volume,.001f)
        instrumentation.runOnMainSync { observer.setVolume(.6f) }
        compose.waitUntil(5000) { observer.snapshot.value.volume == .6f }
        instrumentation.runOnMainSync { volume = session.volume }
        assertEquals(.3f,volume,.015f)
        instrumentation.runOnMainSync { observer.setSleepTimer(null,false) }
        compose.waitUntil(5000) { observer.snapshot.value.sleepTimer == null }
        instrumentation.runOnMainSync { volume = session.volume }
        assertEquals(.6f,volume,.015f)
        assertEquals(PlaybackPhase.PLAYING, observer.snapshot.value.phase)
    }
}