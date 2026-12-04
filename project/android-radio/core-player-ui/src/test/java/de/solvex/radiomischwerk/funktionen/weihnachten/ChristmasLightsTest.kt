package de.solvex.radiomischwerk.funktionen.weihnachten

import de.solvex.radiomischwerk.feature.playerui.*
import androidx.compose.ui.geometry.Rect
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ChristmasLightsTest {
    // Werte der gemeinsamen Szenendatei assets/backgrounds/xmas-player.json.
    private val lights = ChristmasLightProfile(
        spacingWide = 56f, spacingCompact = 42f, inset = 2f, sag = 4.5f,
        bulbWide = 18f, bulbCompact = 14f, cableWide = 3.6f, cableCompact = 3f,
        seed = 1225, shortestMs = 6200, longestMs = 11400, dim = 0f, rest = .82f,
    )

    @Test fun randomSequenceMatchesTheWebsite() {
        // Referenz aus seededRandom(1225) in xmas-frame.js.
        val next = christmasRandom(1225)
        assertEquals(.784531538, next(), 1e-9)
        assertEquals(.688846834, next(), 1e-9)
        assertEquals(.887322397, next(), 1e-9)
    }

    @Test fun eachBulbKeepsTheSameSlowRandomRhythmAsOnTheWebsite() {
        val expected = mapOf(0 to (10280 to -7081), 1 to (8483 to -236), 2 to (10559 to -5183),
            17 to (9410 to -7830), 63 to (7088 to -2070))
        for ((index, timing) in expected) {
            assertEquals(TwinkleTiming(timing.first, timing.second), twinkleTiming(index, lights))
        }
        val periods = List(200) { twinkleTiming(it, lights).periodMs }
        assertTrue(periods.all { it in 6200..11400 })
        assertTrue("Die Takte müssen sich unterscheiden", periods.toSet().size > 150)
    }

    @Test fun inactiveBulbsAreDarkAndLightUpOnlyBriefly() {
        val timing = TwinkleTiming(10_000, 0)
        assertEquals(0f, twinkleOpacity(0, timing, 0f), .0001f)
        assertEquals(1f, twinkleOpacity(2_000, timing, 0f), .0001f)
        assertEquals(0f, twinkleOpacity(4_000, timing, 0f), .0001f)
        assertEquals(0f, twinkleOpacity(7_000, timing, 0f), .0001f)
        assertEquals(twinkleOpacity(1_234, timing, 0f), twinkleOpacity(11_234, timing, 0f), .0001f)
        val lit = (0 until 10_000 step 50).count { twinkleOpacity(it.toLong(), timing, 0f) > .6f }
        assertTrue("Eine Birne leuchtet nur kurz hell: $lit", lit in 30..60)
        // Negativer Versatz wie animation-delay: Die Kurve beginnt mitten im Takt.
        assertEquals(1f, twinkleOpacity(0, TwinkleTiming(10_000, -2_000), 0f), .0001f)
    }

    @Test fun wideLayoutMatchesTheWebsiteWithBulbsUpToTheGarlands() {
        val covered = garlandCover(Rect(0f, 0f, 170f, 109f), mirrored = false) +
            garlandCover(Rect(1066f, 0f, 1236f, 109f), mirrored = true)
        val wide = lightLayout(1236f, 205f, lights, compact = false, covered = covered)
        assertEquals(50, wide.count)
        assertEquals(43, wide.bulbs.size)
        assertEquals(618.018f, wide.bulbs[0].x, .01f)
        assertEquals(2f, wide.bulbs[0].y, .001f)
        assertEquals(672.890f, wide.bulbs[1].x, .01f)
        assertEquals(727.763f, wide.bulbs[2].x, .01f)
        assertTrue("Das Kabel hängt oben durch", wide.spans.first().control.y > wide.spans.first().from.y)
        // Oben reichen die Birnen bis direkt an die Girlanden (eine halbe Birnenbreite Abstand).
        val top = wide.bulbs.filter { it.y < 10f }.map { it.x }
        assertEquals(170f + 9f, top.min(), 1f)
        assertEquals(1066f - 9f, top.max(), 1f)
    }

    @Test fun compactLayoutMatchesTheWebsite() {
        val covered = garlandCover(Rect(0f, 0f, 150f, 96f), mirrored = false) +
            garlandCover(Rect(320f, 0f, 470f, 96f), mirrored = true)
        val compact = lightLayout(470f, 358f, lights, compact = true, covered = covered)
        assertEquals(38, compact.count)
        assertEquals(29, compact.bulbs.size)
        assertEquals(235.235f, compact.bulbs[0].x, .01f)
        assertEquals(274.117f, compact.bulbs[1].x, .01f)
    }

    @Test fun sideBulbsHangCompletelyOnThePlayer() {
        val layout = lightLayout(470f, 358f, lights, compact = true)
        assertTrue(layout.bulbs.all { bulbBounds(it, 14f).left >= 0f && bulbBounds(it, 14f).right <= 470f })
    }
}
