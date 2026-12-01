package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.requiredHeight
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.TrackHistoryEntry
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import de.solvex.radiomischwerk.model.TrackMetadata
import de.solvex.radiomischwerk.model.PublicPageContent
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalTestApi::class)
class TrackHistoryListTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun narrowTableKeepsThreeColumnsAndScrollsToOlderTitlesWithoutTruncation() {
        val entries = (0 until 30).map { index ->
            TrackHistoryEntry(1_793_849_716L - index * 180, TrackMetadata("Ein langer Titel mit mehreren Wörtern $index", "Interpret $index"))
        }
        compose.setContent {
            RadioMischWerkDesign {
                TrackHistoryList(TrackHistorySnapshot(entries = entries, isLoading = false), Modifier.requiredWidth(336.dp).requiredHeight(440.dp))
            }
        }
        listOf("Uhrzeit", "Titel", "Interpret").forEach { compose.onNodeWithText(it).assertIsDisplayed() }
        compose.onNodeWithText("DJ").assertDoesNotExist()
        compose.onNodeWithText("Neueste zuerst · Berliner Zeit").assertDoesNotExist()
        compose.onNodeWithText("Ein langer Titel mit mehreren Wörtern 0").assertIsDisplayed()
        val title = compose.onNodeWithText("Ein langer Titel mit mehreren Wörtern 0").fetchSemanticsNode().boundsInRoot
        val artist = compose.onNodeWithText("Interpret 0").fetchSemanticsNode().boundsInRoot
        assertTrue(title.right < artist.left)
        compose.onNodeWithText("Mehr sehen").performScrollTo()
        compose.onNodeWithText("Mehr sehen").performClick()
        compose.onNodeWithText("Interpret 9").performScrollTo()
        compose.onNodeWithText("Interpret 9").assertIsDisplayed()
        compose.onNodeWithText("Interpret 10").assertDoesNotExist()
        compose.onNodeWithText("Interpret 29").assertDoesNotExist()
        compose.onNodeWithText("Uhrzeit").assertIsNotDisplayed()
        compose.onNodeWithText("Zuletzt gespielt").assertIsNotDisplayed()
        compose.onNodeWithText("Weniger sehen").performScrollTo()
        compose.onNodeWithText("Weniger sehen").performClick()
        compose.onNodeWithText("Interpret 9").assertDoesNotExist()
        compose.onNodeWithText("Ein langer Titel mit mehreren Wörtern 0").assertIsDisplayed()
    }

    @Test
    fun introductionAndHistoryAlwaysShareOneScrollAreaWithFullSizeText() {
        data class Device(val width: Int, val height: Int, val font: Float)
        val devices = listOf(Device(360, 800, 1f), Device(320, 640, 1.8f), Device(800, 360, 1f))
        val device = mutableStateOf(devices.first())
        val content = PublicPageContent("historie", 1, "Welcher Song lief gerade?",
            "Hier findest du die zuletzt gespielten Songs. Entdecke Titel und Interpreten aus unserem Programm. ".repeat(3))
        val entries = (0 until 10).map { index ->
            TrackHistoryEntry(1_793_849_716L - index * 180, TrackMetadata("Beispieltitel $index", "Beispielband $index"))
        }
        compose.setContent {
            val c = device.value
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(c.width.dp, c.height.dp))) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, c.font)) {
                    key(c) {
                        RadioMischWerkDesign {
                            PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT, history = TrackHistorySnapshot(entries = entries, isLoading = false)),
                                {}, currentPage = de.solvex.radiomischwerk.model.RadioPage.HISTORY, pageTexts = mapOf("historie" to content), windowInsets = WindowInsets(0.dp))
                        }
                    }
                }
            }
        }
        for (c in devices) {
            compose.runOnIdle { device.value = c }
            val scrollable = SemanticsMatcher.keyIsDefined(SemanticsActions.ScrollBy)
            compose.onAllNodes(scrollable and (hasTestTag("history-list") or hasAnyAncestor(hasTestTag("history-list"))))
                .assertCountEquals(1)
            for (text in listOf(content.heading, content.intro)) {
                val layouts = mutableListOf<TextLayoutResult>()
                compose.onNodeWithText(text).performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layouts) }
                assertFalse("Vollständiger Text: $c", layouts.single().hasVisualOverflow)
                assertEquals(text.length, layouts.single().getLineEnd(layouts.single().lineCount - 1))
            }
            val introduction = compose.onNodeWithTag("history-introduction")
            val tableHeading = compose.onNodeWithTag("history-heading")
            val before = introduction.getUnclippedBoundsInRoot()
            val tableBefore = tableHeading.getUnclippedBoundsInRoot()
            assertTrue("Einleitung vollständig über der Liste: $c", before.bottom <= tableBefore.top)
            val player = compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot()
            compose.onNodeWithTag("history-list").performSemanticsAction(SemanticsActions.ScrollBy) { it(0f, 60f) }
            val delta = before.top.value - introduction.getUnclippedBoundsInRoot().top.value
            assertTrue("Die gemeinsame Seite bewegt sich: $c", delta > 0)
            assertEquals("Einleitung und Liste bewegen sich gemeinsam: $c", delta,
                tableBefore.top.value - tableHeading.getUnclippedBoundsInRoot().top.value, .5f)
            compose.onNodeWithText("Mehr sehen").performScrollTo().assertIsDisplayed()
            compose.onNodeWithText(content.heading).assertIsNotDisplayed()
            assertEquals(player, compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot())
            compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
            compose.onNodeWithText(content.heading).performScrollTo().assertIsDisplayed()
        }
    }

    @Test
    fun loadingEmptyAndFailureAreDistinctAndCachedRowsStayVisible() {
        val history = mutableStateOf(TrackHistorySnapshot())
        compose.setContent {
            RadioMischWerkDesign {
                TrackHistoryList(history.value)
            }
        }
        compose.onNodeWithText("Titelhistorie wird geladen …").assertIsDisplayed()
        compose.runOnIdle { history.value = TrackHistorySnapshot(isLoading = false) }
        compose.onNodeWithText("Der Sender liefert noch keine gespielten Titel.").assertIsDisplayed()
        compose.runOnIdle { history.value = TrackHistorySnapshot(isLoading = false, hasError = true) }
        compose.onNodeWithText("Die Titelhistorie ist gerade nicht erreichbar. Neuer Versuch folgt automatisch.").assertIsDisplayed()
        compose.runOnIdle {
            history.value = TrackHistorySnapshot(
                entries = listOf(TrackHistoryEntry(java.time.Instant.parse("2026-11-04T23:00:00Z").epochSecond, TrackMetadata("Heavy Cross", "Gossip"))),
                isLoading = false, hasError = true,
            )
        }
        compose.onNodeWithText("Aktualisierung gerade nicht möglich. Zuletzt geladene Titel bleiben sichtbar.").assertIsDisplayed()
        compose.onNodeWithText("Heavy Cross").assertIsDisplayed()
        compose.onNodeWithText("05.11.2026").assertDoesNotExist()
        compose.onNodeWithText("00:00").assertIsDisplayed()
        compose.onNodeWithText("00:00:00").assertDoesNotExist()
    }
}
