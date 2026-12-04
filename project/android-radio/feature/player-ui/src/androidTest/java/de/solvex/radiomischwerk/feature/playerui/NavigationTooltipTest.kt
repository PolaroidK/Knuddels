package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import de.solvex.radiomischwerk.design.RadioIconNavigation
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.design.RadioNavigationIcon
import de.solvex.radiomischwerk.design.RadioNavigationItem
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalTestApi::class)
class NavigationTooltipTest {
    @get:Rule val compose = createComposeRule()
    private var navigations = 0

    private fun show() {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            RadioMischWerkDesign {
                Box(Modifier.fillMaxSize()) {
                    RadioIconNavigation(listOf(
                        RadioNavigationItem("start", "Start", RadioNavigationIcon.START),
                        RadioNavigationItem("team", "Das Team", RadioNavigationIcon.TEAM),
                        RadioNavigationItem("wunschbox", "Wunschbox", RadioNavigationIcon.LOCK, enabled = false),
                        RadioNavigationItem("sendeplan", "Sendeplan", RadioNavigationIcon.SCHEDULE),
                        RadioNavigationItem("historie", "Historie", RadioNavigationIcon.HISTORY),
                    ), "start", { navigations++ }, Modifier.align(Alignment.BottomCenter).padding(24.dp))
                }
            }
        }
        compose.mainClock.advanceTimeByFrame()
    }

    @Test fun mouseHoverShowsThePageNameWithoutNavigating() {
        show()
        compose.onNodeWithTag("navigation-team").performMouseInput { enter(center) }
        compose.mainClock.advanceTimeBy(1_000)
        compose.waitUntil(5_000) { compose.onAllNodesWithText("Das Team").fetchSemanticsNodes().isNotEmpty() }
        compose.mainClock.advanceTimeBy(300)
        compose.onNodeWithText("Das Team").assertIsDisplayed()
        compose.runOnIdle { assertEquals(0, navigations) }
    }

    @Test fun longPressOnALockedTargetShowsItsNameAndLockState() {
        show()
        compose.onNodeWithTag("navigation-wunschbox").performTouchInput { longClick() }
        compose.waitUntil(5_000) { compose.onAllNodesWithText("Wunschbox ist gesperrt").fetchSemanticsNodes().isNotEmpty() }
        compose.mainClock.advanceTimeBy(300)
        compose.onNodeWithText("Wunschbox ist gesperrt").assertIsDisplayed()
        compose.runOnIdle { assertEquals(0, navigations) }
    }
}
