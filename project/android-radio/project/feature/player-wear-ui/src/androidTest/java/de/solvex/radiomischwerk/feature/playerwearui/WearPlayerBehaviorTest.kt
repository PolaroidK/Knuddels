package de.solvex.radiomischwerk.feature.playerwearui

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import java.io.File
import com.google.android.gms.wearable.DataMap
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class WearPlayerBehaviorTest {
    @get:Rule val compose = createComposeRule()

    private fun show(ui: PlayerUiModel, connected: Boolean? = true, ambient: Boolean = false,
                     largeFont: Boolean = false, toggle: () -> Unit = {}) {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density, if (largeFont) 1.8f else 1f)) {
                RadioMischWerkDesign {
                    Box(Modifier.size(192.dp).clip(CircleShape).background(Color.Black).testTag("wear-scene")) {
                        WearPlayerEntry(ui, WishStatus(WishState.QUEUED, 4), connected, toggle, ambient)
                    }
                }
            }
        }
        compose.mainClock.advanceTimeBy(100)
        // Auch im gestoppten Zustand laufen jetzt dekorative Goldreflexe. Die Testuhr bleibt steuerbar.
    }

    private fun capture(name: String) {
        val context = InstrumentationRegistry.getInstrumentation().context
        val file = File(context.getExternalFilesDir(null), "screenshots/$name.png")
        file.parentFile!!.mkdirs()
        file.outputStream().use { output ->
            check(compose.onNodeWithTag("wear-scene").captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, output))
        }
    }

    private fun assertFitsCircle(node: SemanticsNodeInteraction) {
        node.assertIsDisplayed()
        val scene = compose.onNodeWithTag("wear-scene").getUnclippedBoundsInRoot()
        val bounds = node.getUnclippedBoundsInRoot()
        val radius = minOf((scene.right - scene.left).value, (scene.bottom - scene.top).value) / 2f
        for (x in listOf(bounds.left.value, bounds.right.value)) for (y in listOf(bounds.top.value, bounds.bottom.value)) {
            val dx = x - (scene.left.value + scene.right.value) / 2f
            val dy = y - (scene.top.value + scene.bottom.value) / 2f
            assertTrue("Motiv und Texte müssen vollständig innerhalb des Runddisplays liegen",
                dx * dx + dy * dy <= radius * radius + 1f)
        }
    }

    private fun assertWholeText(node: SemanticsNodeInteraction) {
        assertFitsCircle(node)
        val layouts = mutableListOf<TextLayoutResult>()
        node.performSemanticsAction(SemanticsActions.GetTextLayoutResult) { assertTrue(it(layouts)) }
        assertFalse("Die Beschriftung darf keinen Textüberlauf haben: Breite=${layouts.single().didOverflowWidth}, Höhe=${layouts.single().didOverflowHeight}", layouts.single().hasVisualOverflow)
    }

    private fun nextPage() {
        compose.onNodeWithTag("wear-pages").performTouchInput { swipeLeft(durationMillis = 300) }
        compose.mainClock.advanceTimeBy(500)
        compose.waitForIdle()
    }

    @Test fun connectedPhoneCanStartAndStopDuringBuffering() {
        var commands = 0
        show(PlayerUiModel(PlayerDisplayStatus.VERBINDEN, wantsPlayback = true,
            track = TrackMetadata("Abendlicht", "Beispielband")), toggle = { commands++ })
        compose.onNodeWithTag("wear-transport").assertIsEnabled().assertContentDescriptionEquals("Radio stoppen").performClick()
        assertEquals(1, commands)
        capture("wear-buffering")
    }

    @Test fun disconnectedPhoneCannotExposeStaleLiveStateOrSendCommands() {
        show(PlayerUiModel(PlayerDisplayStatus.LIVE, wantsPlayback = true), connected = false)
        compose.onNodeWithTag("wear-transport").assertIsNotEnabled()
        compose.onNodeWithText("LIVE").assertDoesNotExist()
        assertFitsCircle(compose.onNodeWithTag("wear-vinyl"))
        assertWholeText(compose.onNodeWithText("MischWerk"))
        assertWholeText(compose.onNodeWithText("Getrennt"))
        capture("wear-disconnected")
        nextPage()
        assertWholeText(compose.onNodeWithText("Handy nicht verbunden"))
        capture("wear-disconnected-details")
    }

    @Test fun unknownConnectionCannotSendCommands() {
        show(PlayerUiModel(PlayerDisplayStatus.LIVE), connected = null)
        compose.onNodeWithTag("wear-transport").assertIsNotEnabled()
        compose.onNodeWithText("LIVE").assertDoesNotExist()
    }

    @Test fun stationPauseDisablesPlayback() {
        show(PlayerUiModel(PlayerDisplayStatus.SENDEPAUSE))
        compose.onNodeWithTag("wear-transport").assertIsNotEnabled()
        compose.onAllNodesWithText("Sendepause").onFirst().assertIsDisplayed()
    }

    @Test fun ambientHasNoInteractiveControlOrScrollingText() {
        show(PlayerUiModel(PlayerDisplayStatus.LIVE), ambient = true)
        compose.onNodeWithTag("wear-transport").assertDoesNotExist()
        compose.onNodeWithText("LIVE").assertDoesNotExist()
        capture("wear-ambient")
    }

    @Test fun longTextsAndWishRemainReachableWithLargeFontOnRoundScreen() {
        show(PlayerUiModel(PlayerDisplayStatus.GESTOPPT,
            track = TrackMetadata("Ein sehr langer synthetischer Musiktitel für die kleine Uhr", "Eine lange Beispielband")), largeFont = true)
        compose.onNodeWithTag("wear-transport").assertIsDisplayed()
        assertFitsCircle(compose.onNodeWithTag("wear-vinyl"))
        nextPage(); nextPage(); nextPage()
        assertWholeText(compose.onNodeWithText("DEIN WUNSCH"))
        assertWholeText(compose.onNodeWithText("Platz 4"))
        capture("wear-large-font-wish")
    }

    @Test fun largeFontKeepsWholeVinylAndMainTextInsideRoundScreen() {
        show(PlayerUiModel(PlayerDisplayStatus.GESTOPPT,
            track = TrackMetadata("Abendlicht", "MischWerk")), largeFont = true)
        assertFitsCircle(compose.onNodeWithTag("wear-vinyl"))
        assertFitsCircle(compose.onNodeWithTag("wear-transport"))
        assertWholeText(compose.onNodeWithTag("wear-title"))
        assertWholeText(compose.onNodeWithTag("wear-subtitle"))
        val vinyl = compose.onNodeWithTag("wear-vinyl").fetchSemanticsNode().boundsInRoot
        val title = compose.onNodeWithTag("wear-title").fetchSemanticsNode().boundsInRoot
        assertTrue("Text und Vinyl dürfen sich nicht überlagern", title.top >= vinyl.bottom)
        capture("wear-large-font")
    }

    @Test fun connectionChangeImmediatelyDisablesTransport() {
        val connected = mutableStateOf(true)
        compose.mainClock.autoAdvance = false
        compose.setContent { RadioMischWerkDesign {
            WearPlayerEntry(PlayerUiModel(PlayerDisplayStatus.LIVE), null, connected.value, {})
        } }
        compose.mainClock.advanceTimeBy(100)
        compose.onNodeWithTag("wear-transport").assertIsEnabled()
        compose.runOnIdle { connected.value = false }
        compose.mainClock.advanceTimeBy(100)
        compose.onNodeWithTag("wear-transport").assertIsNotEnabled()
        compose.onNodeWithText("LIVE").assertDoesNotExist()
    }

    @Test fun phoneDataMapKeepsExistingWireNamesAndHandlesUnknownEnums() {
        val controller = WearPlayerRemoteController(InstrumentationRegistry.getInstrumentation().targetContext)
        val data = DataMap().apply {
            putString("status", "LIVE"); putBoolean("wantsPlayback", true)
            putString("title", "Abendlicht"); putString("artist", "Beispielband")
            putString("headingKind", "AUTODJ"); putString("headingValue", "")
        }
        controller.acceptDataMap("/player/state", DataMap.fromByteArray(data.toByteArray()))
        assertEquals(PlayerDisplayStatus.LIVE, controller.state.value.player.displayStatus)
        assertEquals("Abendlicht", controller.state.value.player.track?.title)
        assertEquals(true, controller.state.value.player.wantsPlayback)
        data.putString("status", "FUTURE_STATUS")
        controller.acceptDataMap("/player/state", data)
        assertEquals(PlayerDisplayStatus.STATUS_UNBEKANNT, controller.state.value.player.displayStatus)
        controller.acceptDataMap("/wish/active", DataMap().apply {
            putString("wishState", "QUEUED"); putInt("wishPosition", 4)
        })
        assertEquals(WishStatus(WishState.QUEUED, 4), controller.state.value.wishStatus)
        controller.acceptDataMap("/wish/active", DataMap().apply { putString("wishState", "FUTURE_STATE") })
        assertEquals(null, controller.state.value.wishStatus)
    }

    @Test fun unpairedWearApiAndLifecycleRemainDisconnected() {
        val controller = WearPlayerRemoteController(InstrumentationRegistry.getInstrumentation().targetContext)
        compose.runOnIdle { controller.start(); controller.start() }
        try {
            compose.waitUntil(15_000) { controller.state.value.phoneConnected == false }
            compose.runOnIdle { controller.togglePhonePlayback(); controller.stop() }
            assertEquals(false, controller.state.value.phoneConnected)
            assertEquals(false, controller.state.value.player.wantsPlayback)
        } finally { compose.runOnIdle { controller.stop() } }
    }
}
