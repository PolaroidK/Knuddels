package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File

@OptIn(ExperimentalTestApi::class)
class WorkshopReflectionsTest {
    @get:Rule val compose = createComposeRule()

    @Test fun exactlyTwoGoldLinesAreActuallyDrawnWithLongTextAndOwnWishAcrossTheSizeMatrix() {
        data class Device(val width: Int,val height: Int,val font: Float,val name: String)
        val devices = listOf(Device(320,640,1f,"compact"),Device(360,800,1f,"phone"),Device(412,915,1f,"large"),
            Device(320,800,1.8f,"large-font"),Device(360,800,2f,"largest-font"),Device(568,320,1f,"landscape"),
            Device(840,1100,1f,"tablet"),Device(1200,800,1f,"wide"))
        val device = mutableStateOf(devices.first())
        val ownWish = mutableStateOf(false)
        compose.mainClock.autoAdvance = false
        compose.setContent {
            val c = device.value
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(c.width.dp,c.height.dp))) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density,c.font)) {
                    RadioMischWerkDesign {
                        PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT,
                            track=TrackMetadata("Ein sehr langer vollständiger Titel mit zusätzlichen Informationen ".repeat(8),"Beispielinterpret ".repeat(8))),
                            {},windowInsets=WindowInsets(0.dp),
                            wishStatus=if(ownWish.value) WishStatus(WishState.QUEUED,position=77) else null,
                            wishText="Ein eigener vollständiger Musikwunsch")
                    }
                }
            }
        }
        for (c in devices) for (wish in listOf(false,true)) {
            compose.runOnIdle { device.value=c;ownWish.value=wish }
            compose.mainClock.advanceTimeBy(150)
            val card = compose.onNodeWithTag("player-card")
            val node = card.fetchSemanticsNode()
            val lines = node.config[WorkshopLinesInCard]
            assertEquals("${c.name}, Wunsch $wish",2,lines.size)
            val protected = listOf("player-vinyl-disc","player-sleep-timer","player-info-chevron")
                .map { compose.onNodeWithTag(it,useUnmergedTree=true).fetchSemanticsNode().boundsInRoot }.toMutableList()
            if(wish) protected += compose.onNodeWithTag("player-own-wish").fetchSemanticsNode().boundsInRoot
            for(tag in listOf("player-now-playing","player-track-title")) {
                val text = compose.onNodeWithTag(tag,useUnmergedTree=true)
                val bounds=text.fetchSemanticsNode().boundsInRoot
                val layouts=mutableListOf<TextLayoutResult>()
                text.performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layouts) }
                val layout=layouts.single()
                for(line in 0 until layout.lineCount) protected += Rect(bounds.left+layout.getLineLeft(line),bounds.top+layout.getLineTop(line),
                    minOf(bounds.right,bounds.left+layout.getLineRight(line)),bounds.top+layout.getLineBottom(line))
            }
            val image = card.captureToImage()
            val pixels = image.toPixelMap()
            lines.forEachIndexed { index,line ->
                var gold = 0
                for (step in 0..100) {
                    val point = line.start+(line.end-line.start)*(step/100f)
                    assertFalse("Goldleiste über Text/Bedienung: ${c.name}, Wunsch $wish",protected.any { it.contains(point+node.boundsInRoot.topLeft) })
                    for (dx in -1..1) for (dy in -1..1) {
                        val x=(point.x.toInt()+dx).coerceIn(0,image.width-1)
                        val y=(point.y.toInt()+dy).coerceIn(0,image.height-1)
                        val p=pixels[x,y]
                        if(p.red>.2f && p.red>p.green+.025f && p.green>p.blue+.025f) gold++
                    }
                }
                assertTrue("Goldleiste $index nicht sichtbar: ${c.name}, Wunsch $wish",gold>10)
            }
            if (wish && c.name in listOf("compact","large-font","landscape","tablet") &&
                InstrumentationRegistry.getArguments().getString("captureScreenshots")=="true") {
                val file=File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null),"screenshots/android-reflections-${c.name}.png")
                file.parentFile!!.mkdirs()
                file.outputStream().use { check(image.asAndroidBitmap().compress(Bitmap.CompressFormat.PNG,100,it)) }
            }
        }
    }
}
