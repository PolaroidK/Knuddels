package de.solvex.radiomischwerk

import android.graphics.Bitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.text.TextLayoutResult
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.model.TrackHistoryEntry
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import de.solvex.radiomischwerk.model.TrackMetadata
import java.io.File
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

class NavigationScreenshotTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test fun captureAllTabsWithSyntheticData() {
        assumeTrue(InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true")
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as PlaybackTestApplication
        compose.runOnIdle {
            app.stationSnapshot.value = app.stationSnapshot.value.copy(track = TrackMetadata("Abendlicht", "Beispielband"))
            app.stationHistory.value = TrackHistorySnapshot(isLoading = false, entries = (0 until 10).map { index ->
                TrackHistoryEntry(1_793_966_400L - index * 240, TrackMetadata("Beispieltitel ${index + 1}", "Beispielband"))
            })
        }
        compose.onNodeWithContentDescription("Ton ausschalten").assertDoesNotExist()
        compose.onNodeWithContentDescription("Ton einschalten").assertDoesNotExist()
        compose.onNodeWithTag("player-track-title", useUnmergedTree = true).assertIsDisplayed()
        fun capture(name: String) {
            // Die Rückmeldung wird separat geprüft; die Seitenaufnahme zeigt den anschließenden stabilen Zustand.
            compose.waitUntil(10_000) { compose.onAllNodesWithTag("navigation-feedback").fetchSemanticsNodes().isEmpty() }
            compose.waitForIdle()
            compose.runOnIdle { compose.activity.window.decorView.invalidate() }
            InstrumentationRegistry.getInstrumentation().waitForIdleSync()
            android.os.SystemClock.sleep(500)
            val file = File(app.getExternalFilesDir(null), "screenshots/$name")
            file.parentFile!!.mkdirs()
            // Die Plattformaufnahme enthält auch wiederverwendete Render-Layer des festen Players.
            val bitmap = checkNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot())
            file.outputStream().use {
                check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
            }
            var bright = 0
            val card = compose.onNodeWithTag("player-card").fetchSemanticsNode().boundsInRoot
            for (y in card.top.toInt().coerceAtLeast(0) until card.bottom.toInt().coerceAtMost(bitmap.height) step 4) {
                for (x in card.left.toInt().coerceAtLeast(0) until card.right.toInt().coerceAtMost(bitmap.width) step 4) {
                    val pixel = bitmap.getPixel(x, y)
                    if (android.graphics.Color.red(pixel) > 160 && android.graphics.Color.green(pixel) > 160 &&
                        android.graphics.Color.blue(pixel) > 160) bright++
                }
            }
            check(bright > 80) { "Playertext fehlt in der Plattformaufnahme: $bright helle Prüfpunkte" }
        }
        val routes = listOf("start", "team", "wunschbox", "sendeplan", "historie", "hoerercharts", "charts-hidden")
        val requestedRoute = InstrumentationRegistry.getArguments().getString("screenshotRoute")
        require(requestedRoute == null || requestedRoute in routes)
        (requestedRoute?.let { listOf(it) } ?: routes).forEach { route ->
            if (route == "charts-hidden") {
                compose.runOnIdle { app.songRatingsRepository.state.value = app.songRatingsRepository.state.value.copy(
                    visibility = de.solvex.radiomischwerk.model.ChartsVisibility.HIDDEN) }
                compose.onNodeWithTag("navigation-start").performClick()
            } else if (route == "hoerercharts") {
                compose.onNodeWithTag("navigation-start").performClick()
                compose.onNodeWithTag("homepage-charts-link").performClick()
            } else {
                compose.onNodeWithTag("navigation-$route").performClick()
            }
            compose.onNodeWithTag("navigation-feedback").assertDoesNotExist()
            // Jede Route hat bereits einen eigenen frischen Instrumentationsprozess.
            // Wie bei normaler Bedienung bleibt das bestehende Playerfenster beim Wechsel erhalten.
            if (route == "wunschbox") {
                // Nach Neuaufbau zunächst gesperrt, bis ein frischer offener Status bestätigt ist.
                compose.waitUntil(5_000) { app.wishStatusTracker.broadcastStatus.value?.wishboxOpen == true }
                compose.onNodeWithTag("navigation-wunschbox").performClick()
            }
            val selected = when (route) {
                "hoerercharts", "charts-hidden" -> "start"
                else -> route
            }
            compose.onNodeWithTag("navigation-$selected").assertIsSelected()
            when (route) {
                "start" -> {
                    val layouts = mutableListOf<TextLayoutResult>()
                    compose.onNodeWithText("Die Mischung macht’s.").performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layouts) }
                    assertTrue(layouts.isNotEmpty())
                    val layout = layouts.first()
                    assertFalse("Bühnenüberschrift: size=${layout.size}, paragraph=${layout.multiParagraph.width}x${layout.multiParagraph.height}, lines=${layout.lineCount}, end=${layout.getLineEnd(layout.lineCount - 1)}, text=${layout.layoutInput.text}, constraints=${layout.layoutInput.constraints}", layout.hasVisualOverflow)
                }
                "team" -> {
                    val name = if (app.assets.list("")?.contains("public-radio-preview.json") == true) "Mitglied 1" else "Beispielmoderation"
                    compose.onNodeWithText(name).assertIsDisplayed()
                }
                "wunschbox" -> compose.onNodeWithText("Interpret und Titel").assertIsDisplayed()
                "sendeplan" -> {
                    compose.onNodeWithContentDescription("Vorheriger Tag").assertIsDisplayed()
                    compose.onNodeWithContentDescription("Nächster Tag").assertIsDisplayed()
                    compose.onNodeWithText("Aktuelle Woche").assertDoesNotExist()
                }
                "historie" -> compose.onNodeWithText("Zuletzt gespielt").assertIsDisplayed()
                "charts-hidden" -> {
                    compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
                    compose.onNodeWithTag("homepage-charts-link").assertDoesNotExist()
                }
                "hoerercharts" -> compose.onNodeWithText("Beispielsong 1").assertIsDisplayed()
            }
            capture("android-$route.png")
        }
    }
}
