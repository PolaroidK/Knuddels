package de.solvex.radiomischwerk

import android.content.ComponentName
import android.os.SystemClock
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.lifecycle.Lifecycle
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.gms.tasks.Tasks
import com.google.common.util.concurrent.ListenableFuture
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.firestore.FirebaseFirestore
import de.solvex.radiomischwerk.feature.playback.PlaybackServiceController
import de.solvex.radiomischwerk.feature.playback.RadioPlaybackService
import java.io.File
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

@androidx.media3.common.util.UnstableApi
class FirebaseSeasonalAppearanceTest {
    @get:Rule val compose = createEmptyComposeRule()
    private val instrumentation = InstrumentationRegistry.getInstrumentation()

    @Test fun followsWebSwitch() {
        val args = InstrumentationRegistry.getArguments()
        val phase = args.getString("seasonalPhase")
        assumeTrue(phase != null)
        check(BuildConfig.DEBUG && BuildConfig.FIREBASE_CONFIGURED)
        check(BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST == "127.0.0.1" && BuildConfig.FIREBASE_FIRESTORE_EMULATOR_PORT == 18209)
        val app = instrumentation.targetContext.applicationContext as PlaybackTestApplication
        // Die Android-Testanwendung spricht ausschließlich das gemeinsame Demo-Projekt an.
        FirebaseApp.getApps(app).forEach { it.delete() }
        FirebaseApp.initializeApp(app, FirebaseOptions.Builder().setProjectId("demo-radio-mischwerk-charts")
            .setApplicationId("1:1234567890:android:a1b2c3d4e5f6").setApiKey("demo-emulator-only").build())
        val dir = checkNotNull(app.getExternalFilesDir(null))
        val run = checkNotNull(args.getString("seasonalRun"))
        fun exchange(step: String) {
            File(dir, "$run-ready-$step").writeText(step)
            compose.waitUntil(22_000) { File(dir, "$run-ack-$step").isFile }
        }
        fun expectAppearance(christmas: Boolean) {
            val frame = if (christmas) hasTestTag("christmas-player") else hasTestTag("player-card") or hasTestTag("player-halo")
            compose.waitUntil(25_000) { compose.onAllNodes(frame).fetchSemanticsNodes().isNotEmpty() }
            compose.onNode(frame).assertIsDisplayed()
        }
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            when (phase) {
                "live" -> {
                    expectAppearance(false)
                    playAndCheckTimer(app) { assertContinuous ->
                        for ((step, christmas) in listOf("on-1" to true, "off-1" to false, "on-2" to true, "off-2" to false)) {
                            exchange(step)
                            expectAppearance(christmas)
                            assertContinuous()
                        }
                        val firestore = FirebaseFirestore.getInstance(FirebaseApp.getInstance("appearance-emulator"))
                        Tasks.await(firestore.disableNetwork(), 5, TimeUnit.SECONDS)
                        exchange("playing-offline")
                        expectAppearance(false)
                        assertContinuous()
                        Tasks.await(firestore.enableNetwork(), 5, TimeUnit.SECONDS)
                        expectAppearance(true)
                        assertContinuous()
                        exchange("playing-online")
                        expectAppearance(false)
                        assertContinuous()

                        scenario.moveToState(Lifecycle.State.CREATED)
                        exchange("background")
                        scenario.moveToState(Lifecycle.State.RESUMED)
                        expectAppearance(true)
                        assertContinuous()

                        // Erzwingt einen neuen Listener, während die Emulatorregel noch ablehnt.
                        scenario.moveToState(Lifecycle.State.CREATED)
                        exchange("deny")
                        scenario.moveToState(Lifecycle.State.RESUMED)
                        SystemClock.sleep(2_500)
                        expectAppearance(true)
                        exchange("restore")
                        expectAppearance(false)
                        assertContinuous()
                    }
                }
                "empty" -> expectAppearance(false)
                "reopen" -> expectAppearance(true)
                "offline" -> {
                    // Der Host hat den Firestore-Tunnel vor dem Prozessstart getrennt.
                    expectAppearance(true)
                    exchange("reconnect")
                    expectAppearance(false)
                }
                else -> error("Unbekannte Prüfphase")
            }
        }
    }

    private fun playAndCheckTimer(app: PlaybackTestApplication, step: (() -> Unit) -> Unit) {
        lateinit var observer: PlaybackServiceController
        lateinit var future: ListenableFuture<MediaController>
        instrumentation.runOnMainSync {
            app.timerTestNow = SystemClock.elapsedRealtime()
            observer = PlaybackServiceController(app)
            future = MediaController.Builder(app, SessionToken(app, ComponentName(app, RadioPlaybackService::class.java))).buildAsync()
        }
        val session = future.get(10, TimeUnit.SECONDS)
        val interruptions = AtomicInteger()
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                if (!isPlaying) interruptions.incrementAndGet()
            }
        }
        fun playing(): Boolean {
            var result = false
            instrumentation.runOnMainSync { result = session.isPlaying }
            return result
        }
        try {
            instrumentation.runOnMainSync { session.play() }
            compose.waitUntil(8_000) { playing() }
            compose.onNodeWithTag("player-sleep-timer").performClick()
            compose.onNodeWithTag("sleep-timer-30").performClick()
            compose.waitUntil(6_000) { observer.snapshot.value.sleepTimer != null }
            val deadline = checkNotNull(observer.snapshot.value.sleepTimer).deadlineElapsedMillis
            instrumentation.runOnMainSync { session.addListener(listener) }
            step {
                assertTrue(playing())
                assertEquals(0, interruptions.get())
                assertEquals(deadline, observer.snapshot.value.sleepTimer?.deadlineElapsedMillis)
                val now = checkNotNull(app.timerTestNow) + 1_000
                app.timerTestNow = now
                compose.waitUntil(4_000) {
                    observer.snapshot.value.sleepTimer?.remainingSeconds?.let { it <= (deadline - now + 999) / 1000 } == true
                }
                compose.onNodeWithTag("player-sleep-timer").assertIsDisplayed()
            }
        } finally {
            instrumentation.runOnMainSync {
                session.removeListener(listener)
                session.pause()
                session.release()
                observer.release()
            }
        }
    }
}
