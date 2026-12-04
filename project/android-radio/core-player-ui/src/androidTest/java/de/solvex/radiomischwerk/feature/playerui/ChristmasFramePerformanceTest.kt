package de.solvex.radiomischwerk.feature.playerui

import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.Process
import android.os.SystemClock
import android.view.FrameMetrics
import android.view.Window
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioHaloMode
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.TrackMetadata
import java.util.Locale
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import kotlin.math.ceil

class ChristmasFramePerformanceTest {
    @Test fun measurePlayingFrame() {
        val args = InstrumentationRegistry.getArguments()
        assumeTrue(args.getString("christmasBenchmark") == "true")
        val instrument = InstrumentationRegistry.getInstrumentation()
        val thread = HandlerThread("Weihnachtsplayer-Messung").apply { start() }
        try {
            ActivityScenario.launch(ComponentActivity::class.java).use { scenario ->
                scenario.onActivity { activity ->
                    activity.setContent {
                        RadioMischWerkDesign {
                            Box(Modifier.fillMaxSize().background(Color.Black), contentAlignment = Alignment.TopCenter) {
                                ChristmasPlayer(
                                    PlayerUiModel(PlayerDisplayStatus.LIVE, wantsPlayback = true,
                                        track = TrackMetadata("Jump", "Van Halen")),
                                    enabled = true, mode = RadioHaloMode.ANIMATED, shortLandscape = false,
                                    onTransport = {}, onSetTimer = { _, _ -> }, onInformation = {},
                                    modifier = Modifier.widthIn(max = 840.dp).fillMaxWidth().padding(12.dp, 36.dp),
                                )
                            }
                        }
                    }
                }
                SystemClock.sleep(3_000)
                repeat(3) { index ->
                    val frames = mutableListOf<FrameSample>()
                    val listener = Window.OnFrameMetricsAvailableListener { _, metrics, _ ->
                        synchronized(frames) {
                            frames += FrameSample(
                                metrics.getMetric(FrameMetrics.DRAW_DURATION),
                                metrics.getMetric(FrameMetrics.TOTAL_DURATION),
                                metrics.getMetric(FrameMetrics.DEADLINE),
                            )
                        }
                    }
                    scenario.onActivity { it.window.addOnFrameMetricsAvailableListener(listener, Handler(thread.looper)) }
                    val cpuStart = Process.getElapsedCpuTime()
                    SystemClock.sleep(4_000)
                    val cpuMillis = Process.getElapsedCpuTime() - cpuStart
                    scenario.onActivity { it.window.removeOnFrameMetricsAvailableListener(listener) }
                    val result = synchronized(frames) { frames.toList() }
                    assertTrue("Zu wenige gerenderte Animationsbilder: ${result.size}", result.size >= 60)
                    val missed = result.count { it.deadline > 0 && it.total > it.deadline }
                    val line = String.format(Locale.ROOT,
                        "CHRISTMAS_FRAMES run=%d frames=%d draw_p50_ms=%.3f draw_p95_ms=%.3f total_p50_ms=%.3f total_p95_ms=%.3f missed=%d cpu_ms=%d",
                        index + 1, result.size, percentile(result.map { it.draw }, .50), percentile(result.map { it.draw }, .95),
                        percentile(result.map { it.total }, .50), percentile(result.map { it.total }, .95), missed, cpuMillis)
                    instrument.sendStatus(0, Bundle().apply { putString("stream", "\n$line\n") })
                }
            }
        } finally {
            thread.quitSafely()
        }
    }

    private data class FrameSample(val draw: Long, val total: Long, val deadline: Long)

    private fun percentile(values: List<Long>, rank: Double): Double =
        values.sorted()[ceil(values.size * rank).toInt() - 1] / 1_000_000.0
}
