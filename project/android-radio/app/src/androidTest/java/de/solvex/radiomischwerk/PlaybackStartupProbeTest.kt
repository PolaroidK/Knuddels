package de.solvex.radiomischwerk

import android.content.ComponentName
import android.os.SystemClock
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.test.platform.app.InstrumentationRegistry
import com.google.common.util.concurrent.ListenableFuture
import de.solvex.radiomischwerk.feature.playback.PlaybackDefaults
import de.solvex.radiomischwerk.feature.playback.RadioPlaybackService
import java.io.File
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.ConcurrentHashMap
import de.solvex.radiomischwerk.feature.playback.PlaybackMilestone
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

/** Nur ausdrücklich aktivierte Startzeitmessung am öffentlichen Stream, ohne Wunschversand. */
@androidx.media3.common.util.UnstableApi
class PlaybackStartupProbeTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test fun measureTapToActualPlaybackOnTheRealStream() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val args = InstrumentationRegistry.getArguments()
        assumeTrue(args.getString("playbackStartupProbe") == "true")
        compose.mainClock.autoAdvance = false
        val context = instrumentation.targetContext
        val app = context.applicationContext as PlaybackTestApplication
        if (args.getString("realStation") == "true") {
            compose.waitUntil(20_000) { app.stationRepository.snapshot.value.track != null }
        }
        val originalUri = app.playbackStreamUri
        app.playbackStreamUri = PlaybackDefaults.streamUrl
        android.os.ParcelFileDescriptor.AutoCloseInputStream(instrumentation.uiAutomation.executeShellCommand(
            "pm grant ${context.packageName} android.permission.POST_NOTIFICATIONS",
        )).use { it.readBytes() }
        lateinit var future: ListenableFuture<MediaController>
        instrumentation.runOnMainSync {
            future = MediaController.Builder(context,
                SessionToken(context, ComponentName(context, RadioPlaybackService::class.java))).buildAsync()
        }
        val controller = future.get(10, TimeUnit.SECONDS)
        var previousVolume = 0.5f
        val results = JSONArray()
        try {
            instrumentation.runOnMainSync { previousVolume = controller.volume; controller.stop(); controller.volume = 0f }
            repeat(3) { attempt ->
                val playingAt = AtomicLong()
                val bufferingAt = AtomicLong()
                val rebuffers = AtomicInteger()
                val milestones = ConcurrentHashMap<PlaybackMilestone, Long>()
                app.playbackMilestones = { milestone, at -> milestones.putIfAbsent(milestone, at) }
                val listener = object : Player.Listener {
                    override fun onPlaybackStateChanged(state: Int) {
                        if (state == Player.STATE_BUFFERING) bufferingAt.compareAndSet(0, SystemClock.elapsedRealtime())
                        if (state == Player.STATE_BUFFERING && playingAt.get() > 0) rebuffers.incrementAndGet()
                    }
                    override fun onIsPlayingChanged(isPlaying: Boolean) {
                        if (isPlaying) playingAt.compareAndSet(0, SystemClock.elapsedRealtime())
                    }
                }
                instrumentation.runOnMainSync { controller.addListener(listener) }
                compose.mainClock.advanceTimeByFrame()
                val tappedAt = SystemClock.elapsedRealtime()
                compose.onNodeWithTag("player-transport").performClick()
                compose.waitUntil(25_000) { playingAt.get() > 0 }
                val result = JSONObject().put("attempt", attempt + 1)
                    .put("tapToBufferingMs", bufferingAt.get() - tappedAt)
                    .put("tapToPlayingMs", playingAt.get() - tappedAt)
                // Kurze tatsächliche Wiedergabe auf Stabilität prüfen; Lautstärke bleibt null.
                val stabilityMillis = if (attempt == 0) args.getString("stabilityMillis")?.toLongOrNull()?.coerceIn(1_500, 30_000) ?: 1_500 else 1_500
                SystemClock.sleep(stabilityMillis)
                result.put("stabilityMillis", stabilityMillis).put("rebuffers", rebuffers.get())
                instrumentation.runOnMainSync {
                    check(controller.isPlaying)
                    check(rebuffers.get() == 0)
                    check(!milestones.containsKey(PlaybackMilestone.AUDIO_UNDERRUN))
                    controller.removeListener(listener)
                    controller.stop()
                    controller.volume = 0f
                }
                compose.waitUntil(5_000) {
                    var stopped = false
                    instrumentation.runOnMainSync { stopped = !controller.playWhenReady && controller.mediaItemCount == 0 }
                    stopped
                }
                compose.waitUntil(5_000) { milestones.containsKey(PlaybackMilestone.HTTP_CLOSED) }
                check(milestones.containsKey(PlaybackMilestone.AUDIO_OUTPUT))
                result.put("tapToAudioOutputMs", milestones.getValue(PlaybackMilestone.AUDIO_OUTPUT) - tappedAt)
                result.put("milestonesMs", JSONObject().apply {
                    milestones.forEach { (milestone, at) -> put(milestone.name, at - tappedAt) }
                })
                results.put(result)
                println("PLAYBACK_STARTUP=$result")
                compose.mainClock.advanceTimeByFrame()
            }
            val label = args.getString("probeLabel")?.takeIf { it.matches(Regex("[a-z0-9-]+")) } ?: "baseline"
            val output = File(context.getExternalFilesDir(null), "playback-startup-$label.json")
            output.writeText(JSONObject().put("stream", PlaybackDefaults.streamUrl).put("measurements", results).toString(2))
        } finally {
            instrumentation.runOnMainSync { controller.stop(); controller.volume = previousVolume; controller.release() }
            app.playbackStreamUri = originalUri
            app.playbackMilestones = null
        }
    }
}
