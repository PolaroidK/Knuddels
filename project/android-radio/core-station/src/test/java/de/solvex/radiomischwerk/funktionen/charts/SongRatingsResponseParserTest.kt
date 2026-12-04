package de.solvex.radiomischwerk.funktionen.charts

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.SongRatingCommand
import org.junit.Assert.*
import org.junit.Test

class SongRatingsResponseParserTest {
    private val id = "a".repeat(64)
    private val song = mapOf("id" to id, "title" to "Schöner Song", "artist" to "Beispielband", "timestamp" to 1000, "stars" to 3)
    private fun data(songs: List<Any> = listOf(song)) = mapOf("month" to "2026-11", "serverTime" to 1_794_312_000_000L, "songs" to songs)
    @Test fun preservesServerIdsMonthAndOwnStarsWithoutGeneratingAnIdentity() {
        val recent = SongRatingsResponseParser.recent(data())
        assertEquals(id, recent.songs.single().id)
        assertEquals(3, recent.songs.single().stars)
        assertEquals("2026-11", recent.month)
        assertTrue(SongRatingsResponseParser.recent(data(emptyList())).songs.isEmpty())
    }
    @Test fun rejectsMalformedNumbersIdsDuplicatesAndOversizedLists() {
        listOf(song + ("stars" to 6), song + ("stars" to 2.5), song + ("stars" to "3"), song + ("id" to "own-id"),
            song + ("timestamp" to 1_794_312_000_001L)).forEach {
            assertTrue(runCatching { SongRatingsResponseParser.recent(data(listOf(it))) }.isFailure)
        }
        assertTrue(runCatching { SongRatingsResponseParser.recent(data(List(11) { song })) }.isFailure)
        assertTrue(runCatching { SongRatingsResponseParser.recent(data(listOf(song, song))) }.isFailure)
        assertTrue(runCatching { SongRatingsResponseParser.recent(data() + ("month" to "2026-13")) }.isFailure)
    }
    @Test fun visibilityRequiresABooleanAndReceiptsMustConfirmTheExactSubmission() {
        assertFalse(SongRatingsResponseParser.visibility(mapOf("visible" to false)))
        assertTrue(runCatching { SongRatingsResponseParser.visibility(mapOf("visible" to "false")) }.isFailure)
        val command = SongRatingCommand("command", "2026-11", id, 4)
        val response = mapOf("saved" to true, "month" to command.month, "songId" to id, "stars" to 4)
        assertEquals(4, SongRatingsResponseParser.receipt(response, command).stars)
        assertEquals(0, SongRatingsResponseParser.receipt(response + ("stars" to 0), command.copy(stars = 0)).stars)
        listOf(response + ("saved" to false), response + ("songId" to "b".repeat(64)), response + ("month" to "2026-12"),
            response + ("stars" to 3)).forEach { assertTrue(runCatching { SongRatingsResponseParser.receipt(it, command) }.isFailure) }
    }
}
