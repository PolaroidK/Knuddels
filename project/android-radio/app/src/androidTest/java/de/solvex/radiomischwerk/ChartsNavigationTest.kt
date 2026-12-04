package de.solvex.radiomischwerk

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.espresso.Espresso
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.model.ChartsVisibility
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class ChartsNavigationTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()
    private val ratings get() = (InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as PlaybackTestApplication).songRatingsRepository

    @Test fun historyAlwaysOccupiesTheFifthSlotAndChartsOpenFromHome() {
        compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
        compose.onNodeWithTag("navigation-hoerercharts").assertDoesNotExist()
        compose.onNodeWithTag("navigation-menu").assertDoesNotExist()
        compose.onNodeWithTag("navigation-historie").performClick()
        compose.onNodeWithText("Zuletzt gespielt").assertIsDisplayed()
        compose.onNodeWithTag("navigation-historie").assertIsSelected()
        Espresso.pressBack()
        compose.onNodeWithTag("history-menu").assertDoesNotExist()
        compose.onNodeWithTag("navigation-start").assertIsSelected()
        compose.onNodeWithTag("homepage-charts-link").performClick()
        compose.onNodeWithTag("charts-page").assertIsDisplayed()
        compose.onNodeWithTag("navigation-start").assertIsSelected()
        compose.onNodeWithTag("navigation-historie").assertIsDisplayed().assertIsNotSelected()
        compose.onNodeWithTag("navigation-menu").assertDoesNotExist()
        Espresso.pressBack()
        compose.onNodeWithTag("homepage-charts-link").assertIsDisplayed()
    }

    @Test fun hiddenChartsRemoveTheHomeButtonAndCloseAnAlreadyOpenChartsPage() {
        val original = ratings.state.value
        try {
            compose.onNodeWithTag("homepage-charts-link").assertIsDisplayed().performClick()
            compose.onNodeWithTag("charts-page").assertIsDisplayed()
            compose.runOnIdle { ratings.state.value = ratings.state.value.copy(visibility = ChartsVisibility.HIDDEN) }
            compose.onNodeWithTag("charts-page").assertDoesNotExist()
            compose.onNodeWithTag("navigation-start").assertIsSelected()
            compose.onNodeWithTag("navigation-menu").assertDoesNotExist()
            compose.onNodeWithTag("navigation-hoerercharts").assertDoesNotExist()
            compose.onNodeWithTag("homepage-charts-link").assertDoesNotExist()
            compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
            compose.runOnIdle { ratings.state.value = ratings.state.value.copy(visibility = ChartsVisibility.UNKNOWN) }
            compose.onNodeWithTag("homepage-charts-link").assertDoesNotExist()
            compose.onNodeWithTag("navigation-hoerercharts").assertDoesNotExist()
            compose.onNodeWithTag("navigation-historie").performClick()
            compose.onNodeWithText("Zuletzt gespielt").assertIsDisplayed()
            compose.onNodeWithTag("navigation-historie").assertIsSelected()
            compose.onNodeWithTag("navigation-start").performClick()
            compose.onNodeWithTag("homepage-charts-link").assertDoesNotExist()
            compose.runOnIdle { ratings.state.value = original }
            compose.onNodeWithTag("homepage-charts-link").assertIsDisplayed()
        } finally { compose.runOnIdle { ratings.state.value = original } }
    }

    @Test fun ratingsUseIndependentSongsAndAllTenRemainReachable() {
        val original = ratings.state.value
        val recent = checkNotNull(original.recent)
        try {
            compose.onNodeWithTag("homepage-charts-link").performClick()
            val id = recent.songs.first().id
            compose.onNodeWithTag("rating-$id-4").performScrollTo().performClick().assertIsSelected()
            compose.onNodeWithTag("rated-song-${recent.songs.last().id}").performScrollTo().assertIsDisplayed()
            assertEquals(4, ratings.state.value.recent!!.songs.first().stars)
            assertEquals(0, ratings.state.value.recent!!.songs.last().stars)
            compose.onNodeWithTag("rating-remove-$id").performScrollTo().performClick()
            assertEquals(0, ratings.state.value.recent!!.songs.first().stars)
            compose.onNodeWithTag("rating-remove-$id").assertDoesNotExist()
            compose.onNodeWithTag("navigation-historie").performClick()
            compose.onNodeWithText("Zuletzt gespielt").assertIsDisplayed()
        } finally { compose.runOnIdle { ratings.state.value = original } }
    }
}
