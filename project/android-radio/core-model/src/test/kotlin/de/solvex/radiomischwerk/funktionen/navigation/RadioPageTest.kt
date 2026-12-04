package de.solvex.radiomischwerk.funktionen.navigation

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RadioPageTest {
    @Test fun keysMatchContentPageIds() {
        assertEquals(listOf("start", "sendeplan", "team", "wunschbox", "historie", "hoerercharts"), RadioPage.entries.map { it.key })
        RadioPage.entries.forEach { assertEquals(it, RadioPage.fromKey(it.key)) }
        assertNull(RadioPage.fromKey("unbekannt"))
    }

    @Test fun lockedPagesFallBackToStart() {
        assertEquals(RadioPage.START, RadioPageAccess.resolve(RadioPage.WISHBOX, wishboxOpen = false, chartsVisible = true))
        assertEquals(RadioPage.WISHBOX, RadioPageAccess.resolve(RadioPage.WISHBOX, wishboxOpen = true, chartsVisible = false))
        assertEquals(RadioPage.START, RadioPageAccess.resolve(RadioPage.CHARTS, wishboxOpen = true, chartsVisible = false))
        assertEquals(RadioPage.CHARTS, RadioPageAccess.resolve(RadioPage.CHARTS, wishboxOpen = false, chartsVisible = true))
        listOf(RadioPage.START, RadioPage.SCHEDULE, RadioPage.TEAM, RadioPage.HISTORY).forEach {
            assertTrue(RadioPageAccess.isAvailable(it, wishboxOpen = false, chartsVisible = false))
        }
        assertFalse(RadioPageAccess.isAvailable(RadioPage.WISHBOX, wishboxOpen = false, chartsVisible = true))
    }

    @Test fun chartsKeepStartSelectedInNavigation() {
        assertEquals(RadioPage.START, RadioPageAccess.navigationSelection(RadioPage.CHARTS))
        assertEquals(RadioPage.HISTORY, RadioPageAccess.navigationSelection(RadioPage.HISTORY))
    }
}
