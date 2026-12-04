package de.solvex.radiomischwerk

import android.content.ComponentName
import android.content.Intent
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.semantics.SemanticsActions
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.test.platform.app.InstrumentationRegistry
import com.google.common.util.concurrent.ListenableFuture
import de.solvex.radiomischwerk.feature.playback.PlaybackServiceController
import de.solvex.radiomischwerk.feature.playback.RadioPlaybackService
import de.solvex.radiomischwerk.feature.playback.PlayerViewModel
import androidx.lifecycle.ViewModelProvider
import de.solvex.radiomischwerk.model.PlaybackPhase
import de.solvex.radiomischwerk.model.TrackMetadata
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.assertEquals
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test

@androidx.media3.common.util.UnstableApi
class PlaybackSessionTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private lateinit var session: MediaController
    private lateinit var observer: PlaybackServiceController

    @Before
    fun connectToRealService() {
        val context = instrumentation.targetContext
        val app = context.applicationContext as PlaybackTestApplication
        app.stationSnapshot.value = app.stationSnapshot.value.copy(track = TrackMetadata("Testsignal", "Lokale Audiodatei"))
        lateinit var future: ListenableFuture<MediaController>
        instrumentation.runOnMainSync {
            observer = PlaybackServiceController(context)
            future = MediaController.Builder(
                context,
                SessionToken(context, ComponentName(context, RadioPlaybackService::class.java)),
            ).buildAsync()
        }
        session = future.get(10, TimeUnit.SECONDS)
        instrumentation.runOnMainSync { session.pause() }
        awaitStopped()
    }

    @After
    fun releaseControllers() {
        instrumentation.runOnMainSync {
            if (::session.isInitialized) { session.pause(); session.release() }
            if (::observer.isInitialized) observer.release()
        }
    }

    @Test
    fun notificationPermissionResultDoesNotStartOrRestartAudio() {
        lateinit var viewModel: PlayerViewModel
        compose.runOnIdle {
            viewModel = ViewModelProvider(compose.activity)[PlayerViewModel::class.java]
            viewModel.onNotificationPermissionResult(false)
        }
        android.os.SystemClock.sleep(500)
        awaitStopped()
        instrumentation.runOnMainSync { session.play() }
        awaitLive()
        compose.runOnIdle { viewModel.onNotificationPermissionResult(true) }
        awaitLive()
        instrumentation.runOnMainSync { session.pause() }
        awaitStopped()
        compose.runOnIdle { viewModel.onNotificationPermissionResult(true) }
        android.os.SystemClock.sleep(500)
        awaitStopped()
    }

    @Test
    fun mediaPauseAndResumeStayConsistentOverRepeatedCycles() {
        repeat(3) {
            instrumentation.runOnMainSync { session.play() }
            awaitLive()
            instrumentation.runOnMainSync { session.pause() }
            awaitStopped()
        }
        instrumentation.runOnMainSync { session.play() }
        awaitLive()
        instrumentation.runOnMainSync { session.play() }
        awaitLive()
    }

    @Test
    fun informationPopupUpdatesWithoutRestartingAudioOrSleepTimer() {
        val app = instrumentation.targetContext.applicationContext as PlaybackTestApplication
        instrumentation.runOnMainSync { observer.setVolume(1f); session.play(); observer.setSleepTimer(15, true) }
        awaitLive()
        compose.waitUntil(5_000) { observer.snapshot.value.sleepTimer != null }
        val deadline = observer.snapshot.value.sleepTimer!!.deadlineElapsedMillis
        val interruptions = AtomicInteger()
        val listener = object : Player.Listener {
            // Metadaten verwenden replaceMediaItem; dessen Playlist-Ereignis ist kein Audiostart.
            override fun onIsPlayingChanged(isPlaying: Boolean) { if (!isPlaying) interruptions.incrementAndGet() }
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_BUFFERING) interruptions.incrementAndGet()
            }
        }
        instrumentation.runOnMainSync { session.addListener(listener) }
        compose.onNodeWithTag("player-track-summary").performClick()
        compose.onNodeWithTag("player-info-title").assertTextEquals("Testsignal")
        compose.runOnIdle { app.stationSnapshot.value = app.stationSnapshot.value.copy(
            track = TrackMetadata("Neuer Titel im geöffneten Popup", "Neue Beispielband")) }
        compose.onNodeWithTag("player-info-title").assertTextEquals("Neuer Titel im geöffneten Popup")
        compose.onNodeWithTag("player-info-artist").assertTextEquals("Neue Beispielband")
        compose.onNodeWithTag("player-info-close").performClick()
        awaitLive()
        assertEquals(deadline, observer.snapshot.value.sleepTimer!!.deadlineElapsedMillis)
        assertEquals(0, interruptions.get())
        instrumentation.runOnMainSync {
            assertEquals(1f, session.volume, .001f)
            session.removeListener(listener)
            observer.setSleepTimer(null, false)
        }
    }

    @Test
    fun immediateResumeAfterStopAndActivityRecreationKeepAudioAndUiInSync() {
        instrumentation.runOnMainSync { session.play() }
        awaitLive()
        repeat(3) {
            instrumentation.runOnMainSync { session.pause(); session.play() }
            awaitLive()
        }
        instrumentation.runOnMainSync { observer.setVolume(0.35f) }
        compose.waitUntil(5_000) { observer.snapshot.value.volume == 0.35f }
        compose.activityRule.scenario.recreate()
        awaitLive()
        compose.onNodeWithTag("player-volume-slider").assertDoesNotExist()
        instrumentation.runOnMainSync { assertEquals(0.35f, session.volume, .001f) }
        instrumentation.runOnMainSync { observer.toggleMute() }
        compose.waitUntil(5_000) { observer.snapshot.value.muted }
        compose.activityRule.scenario.recreate()
        awaitLive()
        instrumentation.runOnMainSync { observer.toggleMute() }
        compose.waitUntil(5_000) { !observer.snapshot.value.muted && observer.snapshot.value.volume == 0.35f }
    }

    @Test
    fun titleChangesReachUiAndMediaSessionWithoutRebufferingOrRestart() {
        instrumentation.runOnMainSync { session.play() }
        awaitLive()
        val interruptions = AtomicInteger()
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) { if (!isPlaying) interruptions.incrementAndGet() }
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_BUFFERING) interruptions.incrementAndGet()
            }
        }
        instrumentation.runOnMainSync { session.addListener(listener) }
        try {
            val app = instrumentation.targetContext.applicationContext as PlaybackTestApplication
            app.stationSnapshot.value = app.stationSnapshot.value.copy(track = TrackMetadata("Neuer Titel", "Neuer Interpret"))
            compose.waitUntil(5_000) {
                var updated = false
                instrumentation.runOnMainSync {
                    updated = session.mediaMetadata.title == "Neuer Titel" && session.mediaMetadata.artist == "Neuer Interpret"
                }
                updated
            }
            compose.onNodeWithTag("player-track-title", useUnmergedTree = true)
                .assertTextEquals("Neuer Titel – Neuer Interpret").assertIsDisplayed()
            awaitLive()
            app.stationSnapshot.value = app.stationSnapshot.value.copy(track = null)
            compose.waitUntil(5_000) {
                var cleared = false
                instrumentation.runOnMainSync { cleared = session.mediaMetadata.title == null && session.mediaMetadata.artist == null }
                cleared
            }
            compose.onNodeWithText("Noch keine Titelinformationen").assertIsDisplayed()
            awaitLive()
            assertEquals(0, interruptions.get())
        } finally {
            instrumentation.runOnMainSync { session.removeListener(listener) }
        }
    }

    @Test
    fun everyTabAndBackgroundKeepTheSameAudioSessionPlaying() {
        instrumentation.runOnMainSync { session.play() }
        awaitLive()
        val interruptions = AtomicInteger()
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) { if (!isPlaying) interruptions.incrementAndGet() }
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState != Player.STATE_READY) interruptions.incrementAndGet()
            }
        }
        instrumentation.runOnMainSync { session.addListener(listener) }
        try {
            listOf("team", "wunschbox", "sendeplan", "historie", "hoerercharts", "start").forEach { route ->
                if (route == "hoerercharts") {
                    compose.onNodeWithTag("navigation-start").performClick()
                    compose.onNodeWithTag("homepage-charts-link").performClick()
                } else compose.onNodeWithTag("navigation-$route").performClick()
                awaitLive()
                compose.onNodeWithTag("navigation-${if (route == "hoerercharts") "start" else route}").assertIsSelected()
                awaitLive()
            }
            var positionBefore = 0L
            instrumentation.runOnMainSync { positionBefore = session.currentPosition }
            instrumentation.uiAutomation.executeShellCommand("input keyevent KEYCODE_HOME").close()
            val app = instrumentation.targetContext.applicationContext as PlaybackTestApplication
            compose.waitUntil(5_000) { !app.playerScreenVisible }
            compose.waitUntil(5_000) {
                var advanced = false
                instrumentation.runOnMainSync {
                    advanced = session.isPlaying && session.currentPosition > positionBefore + 1_500
                }
                advanced
            }
            instrumentation.targetContext.startActivity(
                Intent(instrumentation.targetContext, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            )
            awaitLive()
            compose.onNodeWithTag("navigation-start").assertIsSelected()
            assertEquals(0, interruptions.get())
        } finally {
            instrumentation.runOnMainSync { session.removeListener(listener) }
        }
    }

    private fun awaitLive() {
        compose.waitUntil(10_000) { observer.snapshot.value.phase == PlaybackPhase.PLAYING }
        compose.waitUntil(5_000) {
            var playing = false
            instrumentation.runOnMainSync { playing = session.isPlaying && session.playWhenReady }
            playing
        }
        compose.onNodeWithContentDescription("Radio stoppen").assertIsDisplayed()
        compose.onNodeWithTag("player-halo").assertExists()
    }

    private fun awaitStopped() {
        compose.waitUntil(5_000) {
            var stopped = false
            instrumentation.runOnMainSync {
                stopped = !session.isPlaying && !session.playWhenReady && session.mediaItemCount == 0 &&
                    session.playbackState == Player.STATE_IDLE
            }
            stopped && observer.snapshot.value.phase == PlaybackPhase.STOPPED && !observer.snapshot.value.wantsPlayback
        }
        compose.onNodeWithContentDescription("Radio abspielen").assertIsDisplayed()
        compose.onNodeWithTag("player-halo").assertDoesNotExist()
    }
}
