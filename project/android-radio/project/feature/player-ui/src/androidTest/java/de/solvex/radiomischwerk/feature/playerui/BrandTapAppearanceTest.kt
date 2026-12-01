package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTouchInput
import de.solvex.radiomischwerk.design.RadioBrandHeader
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class BrandTapAppearanceTest {
    @get:Rule val compose = createComposeRule()

    @Test fun brandTapsHaveNoVisiblePressFeedbackAndStillWork() {
        val taps = mutableListOf<Boolean>()
        compose.setContent { RadioMischWerkDesign { RadioBrandHeader(onBrandTap = { taps.add(it) }) } }
        for ((tag, value) in listOf("brand-mischwerk" to true, "brand-radio" to false)) {
            val before = compose.onRoot().captureToImage().asAndroidBitmap()
            compose.onNodeWithTag(tag).performTouchInput { down(center) }
            compose.waitForIdle()
            val pressed = compose.onRoot().captureToImage().asAndroidBitmap()
            assertTrue("$tag verändert sich während des Antippens", before.sameAs(pressed))
            compose.onNodeWithTag(tag).performTouchInput { up() }
            compose.runOnIdle { assertEquals(value, taps.last()) }
        }
        assertEquals(listOf(true, false), taps)
    }
}
