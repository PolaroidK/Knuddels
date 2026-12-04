package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioHaloMode
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.design.RadioPalette
import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class PlayerHaloRenderTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun animatedColoursReuseNativeShadowMemory() {
        compose.mainClock.autoAdvance = false
        scene(mutableStateOf(RadioHaloMode.ANIMATED), AtomicInteger())
        compose.mainClock.advanceTimeByFrame()
        compose.waitForIdle()
        val before = android.os.Debug.getNativeHeapAllocatedSize()
        repeat(120) {
            compose.mainClock.advanceTimeBy(200)
            compose.waitForIdle()
        }
        val growth = android.os.Debug.getNativeHeapAllocatedSize() - before
        assertTrue("Native Schattendaten wachsen mit den Animationsfarben: $growth Bytes", growth < 24 * 1_048_576L)
        compose.onNodeWithTag("player-halo").assertExists()
    }

    @Test
    fun animatedHaloChangesColourWithoutRecompositionAndDisappearsImmediately() {
        compose.mainClock.autoAdvance = false
        val mode = mutableStateOf(RadioHaloMode.OFF)
        val compositions = AtomicInteger()
        scene(mode, compositions)
        compose.mainClock.advanceTimeByFrame()
        // Den Lichtanteil gegen dieselbe unbeleuchtete, bereits warme Materialfläche messen.
        val unlitInside = insidePixel(save("halo-material-aus.png"), "player-card")
        compose.runOnIdle { mode.value = RadioHaloMode.ANIMATED }
        compose.mainClock.advanceTimeByFrame()
        val blueImage = save("halo-blau.png")
        val blue = sampleHalo(blueImage)
        assertSmoothFalloff(blueImage)
        val initialCompositions = compositions.get()
        assertTrue("Blauer Halo außerhalb der Karte fehlt: $blue", blue.blue > blue.red + .01f)
        val blueEdge = edgePixel(blueImage)
        assertTrue("Die scharfe Ringkante fehlt: $blueEdge", blueEdge.blue > blue.blue + .05f)
        val blueInside = insidePixel(blueImage)
        assertTrue("Der blaue innere Lichtschein fehlt: $blueInside", blueInside.blue - unlitInside.blue > blueInside.red - unlitInside.red + .001f)
        compose.mainClock.advanceTimeBy(14_000)
        val roseImage = save("halo-rosa.png")
        val rose = sampleHalo(roseImage)
        assertTrue("Halo hat die Farbe nicht gewechselt: $rose", rose.red > rose.blue + .01f)
        assertTrue("Die farbige Ringkante fehlt", edgePixel(roseImage).red > rose.red + .05f)
        val roseInside = insidePixel(roseImage)
        assertTrue("Der innere Lichtschein wechselt nicht mit: $roseInside", roseInside.red - unlitInside.red > roseInside.blue - unlitInside.blue + .001f)
        assertEquals(initialCompositions, compositions.get())
        compose.runOnIdle { mode.value = RadioHaloMode.OFF }
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithTag("player-halo").assertDoesNotExist()
        val off = sampleHalo(save("halo-aus.png"), "player-card")
        assertEquals(RadioPalette().canvas.red, off.red, .005f)
        assertEquals(RadioPalette().canvas.green, off.green, .005f)
        assertEquals(RadioPalette().canvas.blue, off.blue, .005f)
    }

    @Test
    fun reducedVariantStaysIceBlueAndDoesNotTintTheContent() {
        compose.mainClock.autoAdvance = false
        val mode = mutableStateOf(RadioHaloMode.STATIC)
        scene(mode, AtomicInteger())
        val image = save("halo-statisch.png")
        val before = sampleHalo(image)
        assertTrue(before.blue > before.red + .005f)
        val bounds = compose.onNodeWithTag("player-halo").fetchSemanticsNode().boundsInRoot
        val centre = image.toPixelMap()[bounds.center.x.toInt(), bounds.center.y.toInt()]
        assertEquals(1f, centre.red, .005f)
        assertEquals(1f, centre.green, .005f)
        assertEquals(1f, centre.blue, .005f)
        val density = InstrumentationRegistry.getInstrumentation().targetContext.resources.displayMetrics.density
        val footer = image.toPixelMap()[bounds.center.x.toInt(), (bounds.bottom + 41 * density).toInt()]
        assertEquals(RadioPalette().canvas.red, footer.red, .005f)
        assertEquals(RadioPalette().canvas.green, footer.green, .005f)
        assertEquals(RadioPalette().canvas.blue, footer.blue, .005f)
        compose.mainClock.advanceTimeBy(16_000)
        assertEquals(before, sampleHalo(compose.onRoot().captureToImage()))
    }

    private fun scene(mode: androidx.compose.runtime.State<RadioHaloMode>, compositions: AtomicInteger) {
        compose.setContent {
            RadioMischWerkDesign {
                Box(Modifier.fillMaxSize().background(RadioPalette().canvas), contentAlignment = Alignment.Center) {
                    PlayerCard(mode.value, Modifier.size(200.dp, 160.dp)) {
                        SideEffect { compositions.incrementAndGet() }
                        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Box(Modifier.size(20.dp).background(Color.White))
                        }
                    }
                }
            }
        }
    }

    private fun sampleHalo(image: ImageBitmap, tag: String = "player-halo"): Color {
        val bounds = compose.onNodeWithTag(tag).fetchSemanticsNode().boundsInRoot
        return image.toPixelMap()[bounds.center.x.toInt(), (bounds.top - 8).toInt()]
    }

    private fun edgePixel(image: ImageBitmap): Color {
        val bounds = compose.onNodeWithTag("player-halo").fetchSemanticsNode().boundsInRoot
        return image.toPixelMap()[bounds.center.x.toInt(), bounds.top.toInt() - 1]
    }

    private fun insidePixel(image: ImageBitmap, tag: String = "player-halo"): Color {
        val bounds = compose.onNodeWithTag(tag).fetchSemanticsNode().boundsInRoot
        val density = InstrumentationRegistry.getInstrumentation().targetContext.resources.displayMetrics.density
        return image.toPixelMap()[bounds.center.x.toInt(), (bounds.top + 6 * density).toInt()]
    }

    private fun assertSmoothFalloff(image: ImageBitmap) {
        val bounds = compose.onNodeWithTag("player-halo").fetchSemanticsNode().boundsInRoot
        val pixels = image.toPixelMap()
        val x = bounds.center.x.toInt()
        // Die beauftragte 1-dp-Ringkante ist scharf; erst dahinter muss der Schatten weich auslaufen.
        val density = InstrumentationRegistry.getInstrumentation().targetContext.resources.displayMetrics.density
        val start = (2 * density).toInt() + 2
        var previous = pixels[x, bounds.top.toInt() - start].blue
        for (distance in (start + 1)..100) {
            val next = pixels[x, bounds.top.toInt() - distance].blue
            assertTrue("Helle Kontur im Verlauf bei $distance px", next <= previous + .005f)
            assertTrue("Abrupte Kante im Verlauf bei $distance px", previous - next < .025f)
            previous = next
        }
    }

    private fun save(name: String): ImageBitmap {
        val image = compose.onRoot().captureToImage()
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val dir = File(context.getExternalFilesDir(null), "halo-pruefung").apply { mkdirs() }
        val file = File(dir, name)
        file.outputStream().use { image.asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) }
        println("HALO_SCREENSHOT=${file.absolutePath}")
        return image
    }
}
