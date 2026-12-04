package de.solvex.radiomischwerk.funktionen.historie

import de.solvex.radiomischwerk.data.station.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class TrackHistoryParserTest {
    @Test
    fun keepsOnlyTheLatestTenReports() {
        val response = (1..40).joinToString(prefix = "[", postfix = "]") { timestamp ->
            """{"timestamp":$timestamp,"metadata":{"song":"Band - Lied $timestamp"}}"""
        }
        val rows = TrackHistoryParser.parse(response, 100_000)
        assertEquals(10, rows.size)
        assertEquals(40L, rows.first().timestampEpochSeconds)
        assertEquals(31L, rows.last().timestampEpochSeconds)
    }
    @Test
    fun keepsRepeatedPlaysAndTitleHyphensButDropsExactDuplicatesAndSortsNewestFirst() {
        val response = """[
          {"timestamp":100,"metadata":{"song":"AC-DC - Thunder-struck - Live"}},
          {"timestamp":200,"metadata":{"song":"AC-DC - Thunder-struck - Live"}},
          {"timestamp":200,"metadata":{"song":"AC-DC - Thunder-struck - Live"}},
          {"timestamp":150,"metadata":{"song":"Titel ohne Interpret"}}
        ]"""
        val rows = TrackHistoryParser.parse(response, 300_000)
        assertEquals(listOf(200L, 150L, 100L), rows.map { it.timestampEpochSeconds })
        assertEquals("Thunder-struck - Live", rows.first().track.title)
        assertEquals("AC-DC", rows.first().track.artist)
        assertEquals("", rows[1].track.artist)
    }

    @Test
    fun ignoresMalformedFutureUnknownAndStationIdRowsWithoutDroppingRealSongs() {
        val response = """[
          null, {}, {"timestamp":"100","metadata":{"song":"A - B"}},
          {"timestamp":0,"metadata":{"song":"A - B"}},
          {"timestamp":301,"metadata":{"song":"A - B"}},
          {"timestamp":100.5,"metadata":{"song":"A - B"}},
          {"timestamp":100,"metadata":{"song":null}},
          {"timestamp":100,"metadata":{"song":123}},
          {"timestamp":100,"metadata":{"song":" Unknown "}},
          {"timestamp":100,"metadata":{"song":" MISCHWERK   dein Radio "}},
          {"timestamp":100,"metadata":{"song":"Dein Mix auf Mischwerk"}},
          {"timestamp":100,"metadata":{"song":"Band - Mischwerk dein Radio Remix"}}
        ]"""
        val rows = TrackHistoryParser.parse(response, 300_000)
        assertEquals(1, rows.size)
        assertEquals("Mischwerk dein Radio Remix", rows.single().track.title)
        assertThrows(IllegalArgumentException::class.java) { TrackHistoryParser.parse("{}", 300_000) }
        assertThrows(IllegalArgumentException::class.java) { TrackHistoryParser.parse("kaputt", 300_000) }
    }
}
