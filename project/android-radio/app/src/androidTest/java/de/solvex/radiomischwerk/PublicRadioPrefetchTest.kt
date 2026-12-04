package de.solvex.radiomischwerk

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.platform.app.InstrumentationRegistry
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Rule
import org.junit.Test

class PublicRadioPrefetchTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()

    @Test fun startPagePreloadsTeamAndThreeWeeksBeforeAnyTabIsOpened() {
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as PlaybackTestApplication
        val repo = app.publicRadioDataSource
        val monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(DayOfWeek.MONDAY)
        compose.waitUntil(5_000) {
            repo.team.value.data != null && (-1L..1L).all { repo.schedule(monday.plusWeeks(it).toString()).value.data != null }
        }
        compose.onNodeWithTag("navigation-start").assertIsSelected()
        compose.mainClock.autoAdvance = false
        compose.onNodeWithTag("navigation-team").performClick()
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithText("Beispielmoderation").assertIsDisplayed()
        compose.onNodeWithText("Wird geladen …").assertDoesNotExist()
        compose.onNodeWithTag("navigation-sendeplan").performClick()
        compose.mainClock.advanceTimeByFrame()
        compose.onNodeWithContentDescription("Vorheriger Tag").assertIsDisplayed()
        compose.onNodeWithText("Wird geladen …").assertDoesNotExist()
    }
}
