package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.input.InputModeManager
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.model.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalTestApi::class)
class RatingAccessibilityTest {
    @get:Rule val compose = createComposeRule()
    @Test fun keyboardFocusAndAccessibleNamesNeverSubmitUntilActivation() {
        val song=mutableStateOf(RatedSong("keyboard","Hold the Line","Toto",1000,0))
        var votes=0
        lateinit var inputMode: InputModeManager
        compose.setContent { RadioMischWerkDesign {
            inputMode = LocalInputModeManager.current
            SongRatingsPage(SongRatingsState(ChartsVisibility.VISIBLE,RecentSongRatings("2026-11",1000,listOf(song.value))),
                {_,value->votes++;song.value=song.value.copy(stars=value)},{},{})
        } }
        (1..5).forEach { value ->
            compose.onNodeWithTag("rating-keyboard-$value").assertContentDescriptionEquals(if(value==1) "1 Stern" else "$value Sterne")
        }
        // Injizierte Testtasten wechseln den Android-Touchmodus nicht automatisch.
        compose.runOnIdle { assertTrue(inputMode.requestInputMode(InputMode.Keyboard)) }
        val third=compose.onNodeWithTag("rating-keyboard-3")
        third.performSemanticsAction(SemanticsActions.RequestFocus) { it() }
        third.assertIsFocused().assertIsNotSelected()
        compose.runOnIdle { assertEquals(0,votes) }
        third.performKeyInput { pressKey(Key.DirectionRight) }
        val fourth=compose.onNodeWithTag("rating-keyboard-4")
        fourth.assertIsFocused().assertIsNotSelected()
        compose.runOnIdle { assertEquals(0,votes) }
        fourth.performKeyInput { pressKey(Key.Enter) }
        fourth.assertIsSelected()
        compose.onNodeWithText("4 von 5 Sternen").assertIsDisplayed()
        compose.runOnIdle { assertEquals(1,votes) }
        compose.onNodeWithTag("rating-remove-keyboard").performClick()
        fourth.assertIsNotSelected()
        compose.onNodeWithText("Noch nicht bewertet").assertIsDisplayed()
        compose.onNodeWithTag("rating-actions-keyboard").assertDoesNotExist()
        compose.runOnIdle { assertEquals(2,votes) }
    }
}
