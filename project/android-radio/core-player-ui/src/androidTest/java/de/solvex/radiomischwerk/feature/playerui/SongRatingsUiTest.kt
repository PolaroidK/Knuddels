package de.solvex.radiomischwerk.feature.playerui

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import java.io.File
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalTestApi::class)
class SongRatingsUiTest {
    @get:Rule val compose = createComposeRule()
    private val id = "a".repeat(64)
    private fun initial() = SongRatingsState(ChartsVisibility.VISIBLE,
        RecentSongRatings("2026-11", 1_794_312_000_000, listOf(RatedSong(id, "Beispielsong", "Beispielband", 1000, 0))))

    @Test fun chartsVisibilityOnlyChangesTheHomeLinkAndHistoryStaysAvailable() {
        val visible = mutableStateOf(true)
        val routes = mutableListOf<String>()
        compose.setContent { RadioMischWerkDesign {
            PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {}, currentPage = de.solvex.radiomischwerk.model.RadioPage.START,
                onNavigate = { routes += it.key }, chartsVisible = visible.value)
        } }
        compose.onNodeWithTag("homepage-charts-link").assertIsDisplayed().performClick()
        compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
        compose.onNodeWithTag("navigation-menu").assertDoesNotExist()
        compose.runOnIdle { visible.value = false }
        compose.onNodeWithTag("history-menu").assertDoesNotExist()
        compose.onNodeWithTag("navigation-menu").assertDoesNotExist()
        compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
        compose.onNodeWithTag("homepage-charts-link").assertDoesNotExist()
        compose.runOnIdle { assertEquals(listOf("hoerercharts"), routes) }
        compose.onNodeWithTag("navigation-historie").performClick()
        compose.runOnIdle { assertEquals(listOf("hoerercharts", "historie"), routes); visible.value = true }
        compose.onNodeWithTag("navigation-menu").assertDoesNotExist()
        compose.onNodeWithTag("navigation-historie").assertIsDisplayed()
        compose.onNodeWithTag("homepage-charts-link").assertIsDisplayed()
    }

    @Test fun starsOnlyShowSavedAfterConfirmationAndOfferRetryOnFailure() {
        val state = mutableStateOf(initial())
        var retries = 0
        compose.setContent { RadioMischWerkDesign {
            Box(Modifier.fillMaxSize().background(Color.Black)) {
                SongRatingsPage(state.value, { songId, stars ->
                    state.value = state.value.copy(actions = mapOf(songId to SongRatingAction(stars, saving = true)))
                }, { retries++ }, {})
            }
        } }
        compose.onNodeWithTag("rating-$id-4").performClick()
        compose.onNodeWithText("Wird gespeichert …").assertIsDisplayed()
        compose.onNodeWithText("4 von 5 Sternen").assertDoesNotExist()
        compose.onNodeWithTag("rating-$id-4").assertIsNotSelected().assertIsNotEnabled()
        compose.runOnIdle { state.value = state.value.copy(actions = mapOf(id to SongRatingAction(4, saving = false, failed = true))) }
        compose.onNodeWithText("Erneut versuchen").performClick()
        compose.runOnIdle {
            assertEquals(1, retries)
            val recent = checkNotNull(state.value.recent)
            state.value = state.value.copy(recent = recent.copy(songs = recent.songs.map { it.copy(stars = 4) }), actions = emptyMap())
        }
        compose.onNodeWithTag("rating-$id-4").assertIsSelected()
        compose.onNodeWithText("4 von 5 Sternen").assertIsDisplayed()
        compose.onNodeWithTag("rating-remove-$id").performClick().assertIsNotEnabled()
        compose.onNodeWithText("Wird entfernt …").assertIsDisplayed()
        compose.onNodeWithTag("rating-$id-4").assertIsSelected().assertIsNotEnabled()
        compose.onAllNodes(SemanticsMatcher.expectValue(RatingStarFilled, true)).assertCountEquals(4)
        compose.runOnIdle { state.value = state.value.copy(actions = mapOf(id to SongRatingAction(0, saving = false, failed = true))) }
        compose.onNodeWithText("Die Rücknahme wurde nicht bestätigt. Bitte erneut versuchen.").assertIsDisplayed()
        compose.onNodeWithTag("rating-$id-4").assertIsSelected()
        compose.onNodeWithText("Erneut versuchen").performClick()
        compose.runOnIdle {
            assertEquals(2, retries)
            val recent = checkNotNull(state.value.recent)
            state.value = state.value.copy(recent = recent.copy(songs = recent.songs.map { it.copy(stars = 0) }), actions = emptyMap())
        }
        compose.onNodeWithTag("rating-remove-$id").assertDoesNotExist()
        compose.onNodeWithTag("rating-$id-4").assertIsNotSelected()
        compose.onAllNodes(SemanticsMatcher.expectValue(RatingStarFilled, true)).assertCountEquals(0)
    }

    @Test fun hoveringStarsPreviewsTheValueWithoutSubmittingAVote() {
        var votes = 0
        compose.setContent { RadioMischWerkDesign {
            Box(Modifier.fillMaxSize().background(Color.Black)) { SongRatingsPage(initial(), { _, _ -> votes++ }, {}, {}) }
        } }
        compose.onNodeWithTag("rating-$id-3").performMouseInput { enter(center) }
        compose.waitForIdle()
        compose.onAllNodes(SemanticsMatcher.expectValue(RatingStarFilled, true)).assertCountEquals(3)
        compose.runOnIdle { assertEquals(0, votes) }
        compose.onNodeWithTag("rating-$id-3").performMouseInput { exit() }
        compose.waitForIdle()
        compose.onAllNodes(SemanticsMatcher.expectValue(RatingStarFilled, true)).assertCountEquals(0)
        compose.onNodeWithTag("rating-$id-3").assertIsNotSelected()
    }

    @Test fun christmasOrnamentsKeepTheSameRatingAndPreview() {
        val christmas = mutableStateOf(true)
        val state = mutableStateOf(initial())
        val votes = mutableListOf<Int>()
        compose.setContent {
            RadioMischWerkDesign(christmas = christmas.value) {
                SongRatingsPage(state.value, { _, value ->
                    votes += value
                    val recent = checkNotNull(state.value.recent)
                    state.value = state.value.copy(recent = recent.copy(songs = recent.songs.map { it.copy(stars = value) }))
                }, {}, {})
            }
        }
        val three = compose.onNodeWithContentDescription("3 Weihnachtskugeln").assertIsDisplayed()
        three.performMouseInput { enter(center) }
        compose.onAllNodes(SemanticsMatcher.expectValue(RatingStarFilled, true)).assertCountEquals(3)
        compose.runOnIdle { assertTrue(votes.isEmpty()) }
        three.performMouseInput { exit() }
        compose.onAllNodes(SemanticsMatcher.expectValue(RatingStarFilled, true)).assertCountEquals(0)
        three.performClick().assertIsSelected()
        compose.onNodeWithText("3 von 5 Weihnachtskugeln").assertIsDisplayed()
        compose.onAllNodes(SemanticsMatcher.expectValue(RatingStarFilled, true)).assertCountEquals(3)
        if (InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true") {
            val file = File(InstrumentationRegistry.getInstrumentation().context.getExternalFilesDir(null),
                "screenshots/android-weihnachtskugeln.png")
            file.parentFile!!.mkdirs()
            file.outputStream().use { check(compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it)) }
        }
        compose.runOnIdle { christmas.value = false }
        compose.onNodeWithContentDescription("3 Sterne").assertIsSelected()
        compose.onNodeWithText("3 von 5 Sternen").assertIsDisplayed()
        compose.runOnIdle { assertEquals(listOf(3), votes) }
    }
}
