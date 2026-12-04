package de.solvex.radiomischwerk.screenshots

import android.graphics.Bitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import androidx.compose.runtime.mutableStateOf
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.feature.playerui.PlayerEntry
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.TrackHistoryEntry
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import de.solvex.radiomischwerk.model.TrackMetadata
import de.solvex.radiomischwerk.model.RadioTicker
import de.solvex.radiomischwerk.model.WishboxStatus
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import java.io.File

class StoreScreenshotTest {
    @get:Rule val compose = createComposeRule()

    @Test fun capturePlayerWithSyntheticHistory() {
        assumeTrue(InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true")
        val tracks = listOf("Abendlicht", "Über den Dächern", "Kleine Auszeit", "Tanz im Regen", "Neuer Morgen",
            "Sternenmeer", "Zwischentöne", "Sommerwind", "Weiterziehen", "Wieder hier")
        val ui = PlayerUiModel(
            displayStatus = PlayerDisplayStatus.GESTOPPT,
            track = TrackMetadata(tracks.first(), "Beispielband"),
            volume = 0.1f,
            history = TrackHistorySnapshot(isLoading = false, entries = tracks.mapIndexed { index, title ->
                TrackHistoryEntry(1_793_966_400L - index * 240, TrackMetadata(title, "Beispielband"))
            }),
        )
        val now = System.currentTimeMillis()
        val state = mutableStateOf(ui)
        val broadcast = WishboxStatus(true, false, topic = "Die Mischung macht’s.",
            updatedAtEpochMillis = now, serverTimeEpochMillis = now,
            ticker = RadioTicker("Künstliche Programminformation für die Vorschau"))
        val broadcastState = mutableStateOf(broadcast)
        compose.mainClock.autoAdvance = false
        compose.setContent {
            RadioMischWerkDesign {
                Box(Modifier.size(411.dp, 930.dp).testTag("store-screenshot")) {
                    PlayerEntry(state.value, {}, broadcastStatus = broadcastState.value, currentPage = de.solvex.radiomischwerk.model.RadioPage.HISTORY,
                        pageTexts = mapOf("historie" to de.solvex.radiomischwerk.model.PublicPageContent("historie", 1,
                            "Welcher Song lief gerade?", "Hier findest du die zuletzt gespielten Songs.")))
                }
            }
        }
        compose.mainClock.advanceTimeBy(100)
        compose.waitForIdle()
        compose.onNodeWithText("Welcher Song lief gerade?").assertIsDisplayed()
        compose.onNode(hasText("Abendlicht") and hasAnyAncestor(hasTestTag("navigation-content"))).assertIsDisplayed()
        val playerBounds = compose.onNodeWithTag("player-card").fetchSemanticsNode().boundsInRoot
        val headingBounds = compose.onNodeWithTag("history-introduction").fetchSemanticsNode().boundsInRoot
        org.junit.Assert.assertEquals("Player und Seitenkopf beginnen an derselben Kante", playerBounds.left, headingBounds.left, .5f)
        org.junit.Assert.assertEquals("Player und Seitenkopf enden an derselben Kante", playerBounds.right, headingBounds.right, .5f)
        val context = InstrumentationRegistry.getInstrumentation().context
        fun capture(name: String) {
            val file = File(context.getExternalFilesDir(null), "screenshots/$name.png")
            file.parentFile!!.mkdirs()
            file.outputStream().use {
                check(compose.onNodeWithTag("store-screenshot").captureToImage().asAndroidBitmap()
                    .compress(Bitmap.CompressFormat.PNG, 100, it))
            }
        }
        capture("android-player")
        // Rein synthetische LIVE-Anzeige; die Aufnahme startet kein Audio.
        compose.runOnIdle { state.value = ui.copy(displayStatus = PlayerDisplayStatus.LIVE, wantsPlayback = true) }
        compose.mainClock.advanceTimeByFrame()
        capture("android-player-live-blue")
        compose.mainClock.advanceTimeBy(14_000)
        capture("android-player-live-rose")
        compose.runOnIdle { state.value = ui }
        compose.mainClock.advanceTimeByFrame()
        capture("android-player-stopped")
        compose.runOnIdle { broadcastState.value = broadcast.copy(wishboxOpen = false) }
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithTag("navigation-wunschbox").assertIsNotEnabled()
        capture("android-player-wishbox-locked")
        compose.onNodeWithTag("navigation-wunschbox").performTouchInput { longClick() }
        compose.mainClock.advanceTimeBy(300)
        compose.onNodeWithText("Wunschbox momentan geschlossen").assertIsDisplayed()
        // Der Tooltip liegt in einem eigenen Fenster; die Plattformaufnahme erfasst beide Fenster.
        val tooltipFile = File(context.getExternalFilesDir(null), "screenshots/android-navigation-tooltip.png")
        val screenshot = InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot()
        tooltipFile.outputStream().use { check(screenshot.compress(Bitmap.CompressFormat.PNG, 100, it)) }
        screenshot.recycle()
    }
}
