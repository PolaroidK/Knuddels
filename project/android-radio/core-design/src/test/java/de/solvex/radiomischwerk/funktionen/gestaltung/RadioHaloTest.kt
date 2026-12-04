package de.solvex.radiomischwerk.funktionen.gestaltung

import de.solvex.radiomischwerk.design.*
import androidx.compose.ui.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Test

class RadioHaloTest {
    @Test
    fun allTwelveKeyframesAndLoopBoundaryMatchTheReference() {
        assertEquals(48_000, RadioHalo.cycleMillis)
        assertEquals(42_000, RadioHalo.playerCycleMillis)
        RadioHalo.keyframes.forEachIndexed { index, expected ->
            val actual = RadioHalo.colorsAt(index / 12f)
            assertColour(expected.edge, actual.edge)
            assertColour(expected.core, actual.core)
            assertColour(expected.near, actual.near)
            assertColour(expected.medium, actual.medium)
            assertColour(expected.far, actual.far)
            assertColour(expected.inner, actual.inner)
        }
        assertEquals(RadioHalo.colorsAt(0f), RadioHalo.colorsAt(1f))
        assertColour(RadioHalo.colorsAt(0f).core, RadioHalo.colorsAt(.9999999f).core)
    }

    @Test
    fun smartphoneTransitionsUseEqualThreeAndAHalfSecondSegmentsAndLinearRgbMixing() {
        val halfWay = RadioHalo.colorsAt(1_750f / RadioHalo.playerCycleMillis)
        // Der sRGB-Farbwert wird wie beim Rendern auf acht Bit je Kanal gerundet.
        assertColour(Color(0xFF9DB1FF), halfWay.core)
    }

    @Test
    fun noPlaybackAlwaysDisablesHaloAndReducedMotionOrPowerSaveUsesIceBlue() {
        listOf(false, true).forEach { animations ->
            listOf(false, true).forEach { powerSave ->
                assertEquals(RadioHaloMode.OFF, RadioHalo.mode(false, animations, powerSave))
            }
        }
        assertEquals(RadioHaloMode.ANIMATED, RadioHalo.mode(true, true, false))
        assertEquals(RadioHaloMode.STATIC, RadioHalo.mode(true, false, false))
        assertEquals(RadioHaloMode.STATIC, RadioHalo.mode(true, true, true))
        assertEquals(Color(0xFFECF4FF), RadioHalo.iceBlue.core)
        assertEquals(RadioHaloLayer(21f, 0f, .075f), RadioHalo.inner)
    }


    private fun assertColour(expected: Color, actual: Color) {
        assertEquals(expected.red, actual.red, .001f)
        assertEquals(expected.green, actual.green, .001f)
        assertEquals(expected.blue, actual.blue, .001f)
    }
}
