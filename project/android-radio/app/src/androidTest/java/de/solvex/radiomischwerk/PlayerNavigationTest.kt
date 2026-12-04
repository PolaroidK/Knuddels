package de.solvex.radiomischwerk

import androidx.compose.ui.test.assertContentDescriptionEquals
import androidx.compose.ui.unit.dp
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import org.junit.Assert.assertEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.assertIsNotDisplayed
import androidx.compose.ui.test.performClick
import androidx.test.espresso.Espresso
import org.junit.Rule
import org.junit.Test
import androidx.lifecycle.Lifecycle
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import de.solvex.radiomischwerk.model.TrackHistoryEntry
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import de.solvex.radiomischwerk.model.TrackMetadata

class PlayerNavigationTest {
    @get:Rule
    val composeTestRule = createAndroidComposeRule<MainActivity>()

    @Test
    fun iconNavigationIsPinnedToBottomAndHasAccessibleNames() {
        composeTestRule.onNodeWithTag("navigation-historie").assertIsDisplayed()
        composeTestRule.onNodeWithTag("navigation-menu").assertDoesNotExist()
        val bar = composeTestRule.onNodeWithTag("navigation-bar").getUnclippedBoundsInRoot()
        val player = composeTestRule.onNodeWithTag("player-card").getUnclippedBoundsInRoot()
        assertTrue(bar.top >= player.bottom)
        val frame = composeTestRule.onNodeWithTag("player-content-frame").getUnclippedBoundsInRoot()
        val content = composeTestRule.onNodeWithTag("navigation-content").getUnclippedBoundsInRoot()
        assertTrue("Die Icon-Leiste bleibt am unteren Rand der sicheren Inhaltsfläche.", frame.bottom - bar.bottom <= 12.dp)
        assertTrue(content.bottom <= bar.top)
        listOf("start" to "Start", "team" to "Das Team", "wunschbox" to "Wunschbox",
            "sendeplan" to "Sendeplan", "historie" to "Historie").forEach { (route, name) ->
            val node = composeTestRule.onNodeWithTag("navigation-$route")
            node.assertIsDisplayed().assertContentDescriptionEquals(name)
            val bounds = node.getUnclippedBoundsInRoot()
            assertTrue(bounds.left >= bar.left && bounds.right <= bar.right)
            assertTrue(bounds.right - bounds.left >= 48.dp)
            assertTrue(bounds.bottom - bounds.top >= 48.dp)
        }
        composeTestRule.onNodeWithTag("navigation-start").assertIsSelected()
    }

    @Test
    fun scrollingHistoryMovesTheWholePageWhileThePlayerRemainsVisible() {
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as PlaybackTestApplication
        try {
            composeTestRule.runOnIdle {
                app.stationHistory.value = TrackHistorySnapshot(
                    entries = (0 until 10).map { index -> TrackHistoryEntry(1_793_849_716L - index * 180,
                        TrackMetadata("Titel $index", "Interpret $index mit einem langen, vollständig lesbaren Namen und weiteren Bandmitgliedern für diese Scrollprüfung")) },
                    isLoading = false,
                )
            }
            composeTestRule.onNodeWithTag("navigation-historie").performClick()
            composeTestRule.onNodeWithText("Mehr sehen").performScrollTo()
            composeTestRule.onNodeWithText("Mehr sehen").assertIsDisplayed()
            composeTestRule.onNodeWithText("Titel 5").assertDoesNotExist()
            composeTestRule.onNodeWithText("Mehr sehen").performClick()
            composeTestRule.onNodeWithText("Titel 9").performScrollTo()
            listOf("JETZT LÄUFT", "Titel 9").forEach {
                composeTestRule.onNodeWithText(it).assertIsDisplayed()
            }
            listOf("Zuletzt gespielt", "Uhrzeit", "Titel", "Interpret").forEach {
                composeTestRule.onNodeWithText(it).assertIsNotDisplayed()
            }
            composeTestRule.onNodeWithTag("navigation-historie").assertIsDisplayed()
            composeTestRule.onNodeWithText("Weniger sehen").performScrollTo()
            composeTestRule.onNodeWithText("Weniger sehen").performClick()
            composeTestRule.onNodeWithText("Titel 0").assertIsDisplayed()
            composeTestRule.onNodeWithText("Titel 9").assertDoesNotExist()
        } finally {
            composeTestRule.runOnIdle { app.stationHistory.value = TrackHistorySnapshot(isLoading = false) }
        }
    }

    @Test
    fun closingWishboxLocksTheTabAndLeavesItsOpenPage() {
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as PlaybackTestApplication
        fun setOpen(open: Boolean) {
            composeTestRule.runOnIdle {
                app.wishRelayApi.wishboxOpen = open
                app.wishStatusTracker.stop()
                app.wishStatusTracker.start()
            }
            composeTestRule.waitUntil(5_000) {
                app.wishStatusTracker.broadcastStatus.value?.wishboxOpen == open
            }
        }
        try {
            setOpen(false)
            composeTestRule.onNodeWithTag("navigation-wunschbox").assertIsNotEnabled().performClick()
            composeTestRule.onNodeWithText("Interpret und Titel").assertDoesNotExist()
            composeTestRule.onNodeWithTag("navigation-start").assertIsSelected()
            setOpen(true)
            composeTestRule.onNodeWithTag("navigation-wunschbox").assertIsEnabled().performClick()
            composeTestRule.onNodeWithText("Interpret und Titel").assertIsDisplayed()
            setOpen(false)
            composeTestRule.onNodeWithTag("navigation-start").assertIsSelected()
            composeTestRule.onNodeWithText("Interpret und Titel").assertDoesNotExist()
            composeTestRule.onNodeWithTag("navigation-wunschbox").assertIsNotEnabled()
        } finally {
            setOpen(true)
        }
    }

    @Test
    fun tabsKeepPlayerVisibleAndSystemBackReturnsToStart() {
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as PlaybackTestApplication
        composeTestRule.waitForIdle()
        assertTrue(app.playerScreenVisible)
        composeTestRule.onNodeWithTag("navigation-wunschbox").performClick()
        composeTestRule.onNodeWithText("Die Mischung macht’s. Welcher Song darf’s sein?").assertIsDisplayed()
        composeTestRule.onNodeWithText("JETZT LÄUFT").assertIsDisplayed()
        composeTestRule.onNodeWithText("Zuletzt gespielt").assertDoesNotExist()
        assertTrue(app.playerScreenVisible)

        Espresso.pressBack()

        composeTestRule.onNodeWithText("JETZT LÄUFT").assertIsDisplayed()
        composeTestRule.onNodeWithText("Die Mischung macht’s.").assertIsDisplayed()
        composeTestRule.onNodeWithTag("navigation-start").assertIsSelected()
        assertTrue(app.playerScreenVisible)
        composeTestRule.activityRule.scenario.moveToState(Lifecycle.State.CREATED)
        assertFalse(app.playerScreenVisible)
        composeTestRule.activityRule.scenario.moveToState(Lifecycle.State.RESUMED)
        composeTestRule.waitForIdle()
        assertTrue(app.playerScreenVisible)
    }
}
