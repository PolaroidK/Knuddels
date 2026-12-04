package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.*
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.design.RadioPageIntroduction
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalTestApi::class)
class ChristmasLayoutParityTest {
    @get:Rule val compose = createComposeRule()

    @Test fun startImageKeepsStandardDimensionsOnHandy() {
        val christmas = mutableStateOf(false)
        val size = mutableStateOf(DpSize(384.dp, 832.dp))
        compose.setContent {
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(size.value)) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, 1f)) {
                    RadioMischWerkDesign(christmas = christmas.value) {
                        PlayerEntry(PlayerUiModel(PlayerDisplayStatus.GESTOPPT), {},
                            windowInsets = WindowInsets(0.dp, 24.dp, 0.dp, 24.dp),
                            chartsVisible = true, christmas = christmas.value)
                    }
                }
            }
        }
        for (screen in listOf(DpSize(384.dp, 832.dp), DpSize(360.dp, 800.dp), DpSize(360.dp, 640.dp))) {
            compose.runOnIdle { size.value = screen; christmas.value = false }
            val normal = compose.onNodeWithTag("homepage-stage").getUnclippedBoundsInRoot()
            val normalBody = compose.onNodeWithTag("navigation-content").getUnclippedBoundsInRoot()
            val normalCard = compose.onNodeWithTag("player-card").getUnclippedBoundsInRoot()
            compose.runOnIdle { christmas.value = true }
            val festive = compose.onNodeWithTag("homepage-stage").getUnclippedBoundsInRoot()
            val festiveBody = compose.onNodeWithTag("navigation-content").getUnclippedBoundsInRoot()
            val festiveCard = compose.onNodeWithTag("christmas-player").getUnclippedBoundsInRoot()
            assertEquals("Das Bühnenbild soll bei $screen gleich breit bleiben (normal $normalBody/$normalCard, festlich $festiveBody/$festiveCard)", normal.width.value, festive.width.value, 1f)
            assertEquals("Das Bühnenbild soll bei $screen gleich hoch bleiben", normal.height.value, festive.height.value, 1f)
            val body = compose.onNodeWithTag("navigation-content").getUnclippedBoundsInRoot()
            assertEquals("Das Bühnenbild bleibt bei $screen mittig", (body.left + body.width / 2).value,
                (festive.left + festive.width / 2).value, 1f)
        }
    }

    @Test fun scheduleHeadingKeepsStandardFontAndLeftAlignment() {
        val christmas = mutableStateOf(false)
        val title = "Dein Sendeplan für die ganze Woche."
        compose.setContent {
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(384.dp, 832.dp))) {
                RadioMischWerkDesign(christmas = christmas.value) {
                    RadioPageIntroduction(title, "", festive = true)
                }
            }
        }
        fun layout(): TextLayoutResult {
            val values = mutableListOf<TextLayoutResult>()
            compose.onNodeWithText(title).performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(values) }
            return values.single()
        }
        val normal = layout()
        val normalBounds = compose.onNodeWithText(title).getUnclippedBoundsInRoot()
        compose.runOnIdle { christmas.value = true }
        val festive = layout()
        val festiveBounds = compose.onNodeWithText(title).getUnclippedBoundsInRoot()
        assertEquals(normal.layoutInput.style.fontSize, festive.layoutInput.style.fontSize)
        assertEquals(normalBounds.left.value, festiveBounds.left.value, .5f)
        assertEquals(normalBounds.width.value, festiveBounds.width.value, .5f)
    }
}
