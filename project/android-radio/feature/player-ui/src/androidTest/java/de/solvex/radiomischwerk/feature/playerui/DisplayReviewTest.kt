package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File

@OptIn(ExperimentalTestApi::class)
class DisplayReviewTest {
    @get:Rule val compose = createComposeRule()

    @Test fun lockedNavigationExplainsRealReasonsWithoutOpeningThePageAndReadableLabelsDoNotFit() {
        val now = System.currentTimeMillis()
        val status = mutableStateOf<WishboxStatus?>(null)
        val large = mutableStateOf(false)
        val routes = mutableListOf<String>()
        var largestLabel = 0f
        compose.setContent {
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(320.dp, 800.dp))) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, if (large.value) 1.8f else 1f)) {
                    val measurer = rememberTextMeasurer()
                    val density = LocalDensity.current
                    largestLabel = with(density) { listOf("Start", "Team", "Wunsch", "Plan", "Historie").maxOf {
                        measurer.measure(it, TextStyle(fontFamily = OutfitFontFamily, fontSize = 14.sp)).size.width
                    }.toDp().value }
                    RadioMischWerkDesign {
                        PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {}, broadcastStatus = status.value,
                            onNavigate = { routes += it.key }, windowInsets = WindowInsets(0.dp))
                    }
                }
            }
        }
        val closed = WishboxStatus(false, false, updatedAtEpochMillis = now, serverTimeEpochMillis = now)
        for (font in listOf(false, true)) {
            compose.runOnIdle { large.value = font }
            for ((value, message) in listOf(null to "Wunschboxstatus momentan unbekannt",
                closed to "Wunschbox momentan geschlossen",
                closed.copy(wishboxOpen = true, updatedAtEpochMillis = now - 60_000) to "Wunschboxstatus nicht aktuell")) {
                compose.runOnIdle { status.value = value }
                compose.onNodeWithTag("navigation-wunschbox").assertIsNotEnabled().performTouchInput { click() }
                compose.onNodeWithText(message).assertIsDisplayed()
                compose.runOnIdle { assertTrue(routes.isEmpty()) }
                compose.onNodeWithTag("navigation-wunschbox").assertIsNotEnabled()
                if (!font && value == closed && InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true") {
                    val file = File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null),
                        "screenshots/android-navigation-locked-feedback.png")
                    file.parentFile!!.mkdirs()
                    file.outputStream().use { check(compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it)) }
                }
            }
            val nav = compose.onNodeWithTag("navigation-bar").getUnclippedBoundsInRoot()
            listOf("start", "team", "wunschbox", "sendeplan", "historie").forEach {
                compose.onNodeWithTag("navigation-$it").assertIsDisplayed().assertWidthIsAtLeast(48.dp).assertHeightIsAtLeast(48.dp)
            }
            if (font) compose.runOnIdle {
                val cell = (nav.width.value - 24f) / 5
                android.util.Log.i("MwPlayerReview", "Navigation: längste Beschriftung 14 sp=$largestLabel dp; Ziel=$cell dp")
                assertTrue("Lesbare Beschriftungen passen bei großer Systemschrift nicht in fünf feste Ziele", largestLabel > cell)
            }
        }
        val expectedRoutes = listOf("team", "sendeplan", "historie", "start")
        expectedRoutes.forEach { route ->
            compose.onNodeWithTag("navigation-$route").performClick()
            compose.onNodeWithTag("navigation-feedback").assertDoesNotExist()
        }
        compose.runOnIdle { assertEquals(expectedRoutes, routes) }
    }

    @Test fun smallLabelsAndExtremeMetadataRemainReadableAndCompleteWithoutMovingTheVolume() {
        compose.mainClock.autoAdvance = false
        data class Device(val width: Int, val height: Int, val font: Float)
        val devices = listOf(Device(320,800,1f), Device(320,800,1.8f), Device(800,360,1f))
        val device = mutableStateOf(devices.first())
        val long = mutableStateOf(false)
        val title = "Ein sehr langer Titel mit weiteren vollständigen Informationen ".repeat(12)
        val artist = "Ein vollständig benannter langer Interpret ".repeat(12)
        compose.setContent {
            val c = device.value
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(c.width.dp,c.height.dp))) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density,c.font)) {
                    RadioMischWerkDesign {
                        val now = System.currentTimeMillis()
                        PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT,
                            track = if(long.value) TrackMetadata(title,artist) else TrackMetadata("Hold the Line","Toto")), {},
                            broadcastStatus = WishboxStatus(false,false,updatedAtEpochMillis=now,serverTimeEpochMillis=now,
                                ticker=RadioTicker("Vollständige synthetische Programminformation")), windowInsets=WindowInsets(0.dp))
                    }
                }
            }
        }
        fun layout(tag: String): TextLayoutResult {
            val values = mutableListOf<TextLayoutResult>()
            compose.onNodeWithTag(tag, useUnmergedTree=true).performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(values) }
            return values.single()
        }
        for (c in devices) {
            compose.runOnIdle { device.value=c;long.value=false };compose.mainClock.advanceTimeBy(100)
            if (compose.onAllNodesWithContentDescription("Lauftext anhalten").fetchSemanticsNodes().isNotEmpty()) {
                compose.onNodeWithContentDescription("Lauftext anhalten").performClick();compose.mainClock.advanceTimeBy(100)
            }
            val card = compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot()
            val timer = compose.onNodeWithTag("player-sleep-timer").getUnclippedBoundsInRoot()
            compose.onNodeWithTag("player-volume-rail").assertDoesNotExist()
            assertTrue(layout("player-now-playing").layoutInput.style.fontSize.value >= 12)
            assertFalse("JETZT LÄUFT vollständig: $c", layout("player-now-playing").hasVisualOverflow)
            compose.runOnIdle { long.value=true };compose.mainClock.advanceTimeBy(100)
            compose.onNodeWithTag("player-track-title",useUnmergedTree=true).assertTextEquals("$title – $artist")
            assertEquals(card.height.value,compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot().height.value,.5f)
            assertEquals(timer.top.value,compose.onNodeWithTag("player-sleep-timer").getUnclippedBoundsInRoot().top.value,.5f)
            compose.onNodeWithTag("player-track-summary").assertHasClickAction().performClick();compose.mainClock.advanceTimeBy(100)
            compose.mainClock.autoAdvance=true
            compose.onNodeWithTag("player-info-title").assertTextEquals("$title")
            compose.onNodeWithTag("player-info-artist").performScrollTo().assertTextEquals("$artist")
            compose.onNodeWithTag("player-info-close").assertIsDisplayed().performClick()
            compose.onNode(isDialog()).assertDoesNotExist()
            compose.mainClock.autoAdvance=false;compose.mainClock.advanceTimeBy(100)
        }
    }
}
