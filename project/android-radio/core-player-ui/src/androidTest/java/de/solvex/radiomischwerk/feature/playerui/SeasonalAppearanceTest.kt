package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import java.io.File
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.min
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class SeasonalAppearanceTest {
    @get:Rule val compose = createComposeRule()

    @Test fun captureChristmasPlayer() {
        val variant = InstrumentationRegistry.getArguments().getString("christmasWidth") ?: "narrow"
        val captureOnly = InstrumentationRegistry.getArguments().getString("christmasCaptureOnly") == "true"
        val state = mutableStateOf(PlayerUiModel(PlayerDisplayStatus.GESTOPPT, track = TrackMetadata("Last Christmas", "Wham!"),
            autoDjUpdatedAtEpochMillis = System.currentTimeMillis()))
        val christmas = mutableStateOf(true)
        var clicks = 0
        val timerCalls = mutableListOf<Pair<Int?, Boolean>>()
        compose.setContent {
            RadioMischWerkDesign(christmas = christmas.value) {
                PlayerEntry(state.value, {
                    clicks++
                    val next = !state.value.wantsPlayback
                    state.value = state.value.copy(wantsPlayback = next,
                        displayStatus = if (next) PlayerDisplayStatus.LIVE else PlayerDisplayStatus.GESTOPPT)
                }, christmas = christmas.value, onSetSleepTimer = { minutes, fade ->
                    timerCalls += minutes to fade
                    state.value = state.value.copy(sleepTimer =
                        minutes?.let { SleepTimer.state(SleepTimer.start(it, 0, 1, fade), 77_000) })
                })
            }
        }
        val card = compose.onNodeWithTag("christmas-player")
        if (captureOnly) {
            val transport = compose.onNodeWithTag("player-transport")
            capture(variant, "stopped")
            transport.performClick()
            compose.onNodeWithContentDescription("Radio stoppen").assertIsDisplayed()
            capture(variant, "playing")
            return
        }
        val snow = compose.onNodeWithTag("christmas-snowfall")
        snow.assertIsDisplayed()
        val branch = compose.onNodeWithTag("christmas-header-branch")
        branch.assertDoesNotExist()
        compose.onNodeWithText("MischWerk", substring = false).assertIsDisplayed()
        val transport = compose.onNodeWithTag("player-transport")
        val timer = compose.onNodeWithTag("player-sleep-timer")
        val wreath = compose.onNodeWithTag("christmas-play-wreath")
        val initialWreath = wreath.getUnclippedBoundsInRoot()
        val bounds = card.getUnclippedBoundsInRoot()
        val button = transport.getUnclippedBoundsInRoot()
        assertTrue(button.width >= 48.dp && button.height >= 48.dp)
        assertTrue("Sleeptimer: ${timer.getUnclippedBoundsInRoot()}, Player: $bounds", timer.getUnclippedBoundsInRoot().height >= 48.dp)
        val summary = compose.onNodeWithTag("player-track-summary").getUnclippedBoundsInRoot()
        val timerBounds = timer.getUnclippedBoundsInRoot()
        assertTrue("Der Player soll länglich sein: $bounds", bounds.width > bounds.height)
        assertTrue("Play, Titel und Timer bleiben in der gewohnten Reihenfolge",
            button.right <= summary.left && summary.right <= timerBounds.left)
        val protected = listOf(transport, timer, compose.onNodeWithTag("player-track-summary"))
            .map { it.assertIsDisplayed().getUnclippedBoundsInRoot() }
        compose.onNodeWithTag("christmas-player-snow").assertExists()
        compose.onNodeWithTag("christmas-player-floor").assertExists()
        // Eckmotive mit ihrem Bild und ihrer Spiegelung; breit zusätzlich die Geschenk-Szenen.
        val decorations = buildList {
            add(Decoration("christmas-garland-left", R.drawable.xmas_eckgirlande, false))
            add(Decoration("christmas-garland-right", R.drawable.xmas_eckgirlande, true))
            add(Decoration("christmas-bow-left", R.drawable.xmas_schleife, false))
            add(Decoration("christmas-bow-right", R.drawable.xmas_schleife, false))
            add(Decoration("christmas-sprig-left", R.drawable.xmas_zweig_unten_links, false))
            add(Decoration("christmas-sprig-right", R.drawable.xmas_zweig_unten_rechts, false))
        }.map { it.copy(box = compose.onNodeWithTag(it.tag).assertExists().getUnclippedBoundsInRoot()) }
        // Girlanden und Zweige sitzen bündig in ihrer Ecke.
        for (item in decorations.filter { "garland" in it.tag || "sprig" in it.tag }) {
            val box = item.box!!
            val horizontal = if (item.tag.endsWith("left")) box.left - bounds.left else bounds.right - box.right
            val vertical = if ("garland" in item.tag) box.top - bounds.top else bounds.bottom - box.bottom
            assertTrue("${item.tag} sitzt nicht in der Ecke: $box in $bounds", kotlin.math.abs(horizontal.value) < 1 && kotlin.math.abs(vertical.value) < 1)
        }
        assertDecorationClear(bounds, decorations, protected, emptyMap(), false)
        val glow = compose.onNodeWithTag("christmas-lights-glow")
        glow.assertDoesNotExist()
        capture(variant, "stopped")
        transport.performClick()
        compose.onNodeWithContentDescription("Radio stoppen").assertIsDisplayed()
        glow.assertIsDisplayed()
        assertEquals("Der Türkranz darf seine Position und Größe nicht wechseln", initialWreath, wreath.getUnclippedBoundsInRoot())
        capture(variant, "playing")
        timer.performClick()
        compose.onNodeWithTag("sleep-timer-fade").performScrollTo().performClick()
        compose.onNodeWithTag("sleep-timer-30").performScrollTo().performClick()
        val remaining = compose.onNodeWithText("28:43").assertIsDisplayed()
        val layout = mutableListOf<TextLayoutResult>()
        remaining.performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layout) }
        assertFalse("Die Restzeit muss vollständig sichtbar sein", layout.single().hasVisualOverflow)
        assertEquals(listOf(30 to true), timerCalls)
        capture(variant, "timer")
        timer.performClick()
        compose.onNodeWithTag("sleep-timer-remaining").assertTextContains("28:43", substring = true)
        compose.onNodeWithTag("sleep-timer-cancel").performScrollTo().performClick()
        assertEquals(null to false, timerCalls.last())
        compose.runOnIdle { christmas.value = false }
        compose.onNodeWithTag("christmas-player").assertDoesNotExist()
        snow.assertDoesNotExist()
        branch.assertDoesNotExist()
        compose.runOnIdle { christmas.value = true }
        compose.onNodeWithContentDescription("Radio stoppen").assertIsDisplayed()
        compose.runOnIdle { assertEquals(1, clicks) }
    }

    private data class Decoration(val tag: String, val image: Int?, val mirrored: Boolean, val box: DpRect? = null)

    /**
     * Birnen und deckende Pixel der Eckmotive dürfen Logos (sichtbare Pixel), Texte und Bedienelemente nicht berühren.
     * Geschenk-Szenen ohne eigenes Bild zählen mit ihrer ganzen Fläche.
     */
    private fun assertDecorationClear(card: DpRect, decorations: List<Decoration>, targets: List<DpRect>,
                                      logos: Map<Int, Pair<Int, Float>>, wide: Boolean) {
        val resources = InstrumentationRegistry.getInstrumentation().targetContext.resources
        val scene = resources.openRawResource(R.raw.xmas_player).bufferedReader().use { ChristmasScene(JSONObject(it.readText())) }
        val width = card.width.value
        val garlandWidth = decorations.first { it.tag == "christmas-garland-left" }.box!!.width.value
        val layout = lightLayout(width, card.height.value, scene.lights, compact = !wide, covered = topGarlandsCover(width, garlandWidth))
        assertTrue("Zu wenige Birnen: ${layout.bulbs.size}", layout.bulbs.size >= 12)
        val protected = targets.map { r -> Rect((r.left - card.left).value, (r.top - card.top).value,
            (r.right - card.left).value, (r.bottom - card.top).value) }
        val bulbWidth = if (wide) scene.lights.bulbWide else scene.lights.bulbCompact
        for (bulb in layout.bulbs) for (zone in protected) {
            assertFalse("Birne ${bulb.index} überschneidet $zone im Player ${card.width} × ${card.height}",
                bulbBounds(bulb, bulbWidth, scene.lights.bulbAspect).overlaps(zone))
        }
        // Logos zählen nur mit ihren sichtbaren Pixeln (ContentScale.Fit mit seitlicher Ausrichtung).
        val logoBitmaps = logos.mapValues { BitmapFactory.decodeResource(resources, it.value.first) }
        fun logoOpaque(index: Int, x: Float, y: Float): Boolean {
            val logo = logoBitmaps[index] ?: return true
            val zone = protected[index]
            val scale = minOf(zone.width / logo.width, zone.height / logo.height)
            val sx = ((x - (zone.left + (zone.width - logo.width * scale) * logos.getValue(index).second)) / scale).toInt()
            val sy = ((y - (zone.top + (zone.height - logo.height * scale) / 2)) / scale).toInt()
            return sx in 0 until logo.width && sy in 0 until logo.height && logo.getPixel(sx, sy) ushr 24 >= 35
        }
        val images = decorations.mapNotNull { it.image }.distinct().associateWith { BitmapFactory.decodeResource(resources, it) }
        try {
            for (item in decorations) {
                val box = item.box!!
                val area = Rect((box.left - card.left).value, (box.top - card.top).value, (box.right - card.left).value, (box.bottom - card.top).value)
                val bitmap = item.image?.let(images::getValue)
                protected.forEachIndexed { index, zone ->
                    val hit = area.intersect(zone)
                    if (hit.width <= 0f || hit.height <= 0f) return@forEachIndexed
                    var y = ceil(hit.top)
                    while (y < floor(hit.bottom)) {
                        var x = ceil(hit.left)
                        while (x < floor(hit.right)) {
                            val alpha = if (bitmap == null) 255 else {
                                val u = (x - area.left) / area.width
                                val sx = (if (item.mirrored) 1f - u else u) * bitmap.width
                                val sy = (y - area.top) / area.height * bitmap.height
                                bitmap.getPixel(min(bitmap.width - 1, sx.toInt()), min(bitmap.height - 1, sy.toInt())) ushr 24
                            }
                            assertTrue("${item.tag} überschneidet $zone bei $x × $y im Player ${card.width} × ${card.height}",
                                alpha < 35 || !logoOpaque(index, x, y))
                            x += 1f
                        }
                        y += 1f
                    }
                }
            }
        } finally {
            images.values.forEach { it.recycle() }
            logoBitmaps.values.forEach { it.recycle() }
        }
    }

    @Test fun snowfallMovesAndRespectsReducedMotion() {
        val moving = mutableStateOf(true)
        compose.mainClock.autoAdvance = false
        compose.setContent {
            Box(Modifier.fillMaxSize().background(Color(0xFF101010))) {
                ChristmasSnowfall(Modifier.matchParentSize(), moving.value)
            }
        }
        compose.mainClock.advanceTimeBy(96)
        val canvas = compose.onNodeWithTag("christmas-snowfall")
        val first = canvas.captureToImage().asAndroidBitmap()
        compose.mainClock.advanceTimeBy(900)
        val second = canvas.captureToImage().asAndroidBitmap()
        assertFalse("Flocken müssen sich sichtbar bewegen", first.sameAs(second))
        compose.runOnIdle { moving.value = false }
        compose.mainClock.advanceTimeBy(96)
        val still = canvas.captureToImage().asAndroidBitmap()
        compose.mainClock.advanceTimeBy(900)
        assertTrue("Bei reduzierter Bewegung bleibt das Bild gleich", still.sameAs(canvas.captureToImage().asAndroidBitmap()))
    }

    private fun capture(variant: String, state: String) {
        val directory = InstrumentationRegistry.getInstrumentation().targetContext.getExternalFilesDir(null)
        val bounds = compose.onNodeWithTag("christmas-player").fetchSemanticsNode().boundsInRoot
        val full = compose.onRoot().captureToImage().asAndroidBitmap()
        if (state == "stopped") {
            File(directory, "android-$variant-snowfall.png").outputStream().use {
                check(full.compress(Bitmap.CompressFormat.PNG, 100, it))
            }
        }
        val pad = (bounds.left * .85f).toInt()
        val top = (bounds.top.toInt() - pad).coerceAtLeast(0)
        val clipped = Bitmap.createBitmap(full, (bounds.left.toInt() - pad).coerceAtLeast(0), top,
            (bounds.width.toInt() + 2 * pad).coerceAtMost(full.width), (bounds.height.toInt() + 2 * pad).coerceAtMost(full.height - top))
        File(directory, "android-$variant-$state.png").outputStream().use {
            check(clipped.compress(Bitmap.CompressFormat.PNG, 100, it))
        }
    }
}
