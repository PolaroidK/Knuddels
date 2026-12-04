package de.solvex.radiomischwerk.funktionen.sendeplan

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class ScheduleEditorTest {
    @Test fun onlyTheOrderedSequenceUnlocksAndCanBeReset() {
        val sequence = EditorUnlockSequence()
        repeat(5) { assertFalse(sequence.tap(false)) }
        repeat(4) { assertFalse(sequence.tap(true)) }
        assertFalse(sequence.tap(false))
        repeat(5) { assertFalse(sequence.tap(true)) }
        repeat(4) { assertFalse(sequence.tap(false)) }
        assertTrue(sequence.tap(false))
        repeat(5) { sequence.tap(true) }; sequence.reset()
        repeat(5) { assertFalse(sequence.tap(false)) }
    }
    @Test fun fullHoursOvernightAndThreeWeeksMatchTheExistingContract() {
        val monday = LocalDate.of(2026, 11, 9)
        val entry = PublicScheduleEntry("", "2026-11-11", "22:00", "02:00", "live", "fixed", "Beispiel", "Nachtmusik")
        assertTrue(validScheduleDraft(entry, monday))
        assertFalse(validScheduleDraft(entry.copy(start = "22:30"), monday))
        assertFalse(validScheduleDraft(entry.copy(end = "22:00"), monday))
        assertFalse(validScheduleDraft(entry.copy(topic = " "), monday))
        assertFalse(validScheduleDraft(entry.copy(moderator = " "), monday))
        assertFalse(validScheduleDraft(entry.copy(date = "2026-11-23"), monday))
        assertTrue(validScheduleDraft(entry.copy(timing = "allDay", start = "00:00", end = ""), monday))
        assertEquals("2026-11-09", scheduleMonday(entry.date))
        assertTrue(entry.copy(id = "autodj_20261111_0_1440").isGeneratedScheduleGap())
        assertFalse(entry.copy(id = "mw_entry").isGeneratedScheduleGap())
    }
}
