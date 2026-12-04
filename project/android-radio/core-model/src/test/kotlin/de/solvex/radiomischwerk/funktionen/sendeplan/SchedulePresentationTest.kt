package de.solvex.radiomischwerk.funktionen.sendeplan

import de.solvex.radiomischwerk.model.*
import java.io.File
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Test

class SchedulePresentationTest {
    @Test fun sharedCasesMatchTheWebContractAndNativeTimeResources() {
        val xml = File(System.getProperty("schedule.strings")).readText()
        fun string(name: String) = Regex("<string name=\"$name\">([^<]+)</string>").find(xml)!!.groupValues[1]
        val entries = mutableListOf<PublicScheduleEntry>()
        val expected = mutableListOf<String>()
        var name = ""
        var day = ""
        var count = 0
        File(System.getProperty("schedule.fixture")).forEachLine { line ->
            if (line.isNotBlank() && !line.startsWith("#")) {
                val fields = line.split('\t')
                val v = fields.drop(1)
                when (fields[0]) {
                    "CASE" -> { name = v[0]; day = v[1]; entries.clear(); expected.clear() }
                    "ENTRY" -> entries += PublicScheduleEntry(v[0],v[1],v[2],v[3],v[4],v[5],"Moderation","Sendung",v[6].toLongOrNull())
                    "EXPECT" -> expected += v.joinToString("\t")
                    "END" -> {
                        val actual = scheduleDayRows(entries,day).map { row ->
                            listOf(row.start.toString(),row.end.toString(),row.source?.id ?: "-",row.sourceTiming ?: "-",
                                row.timeLabel(string("public_schedule_all_day")) { start,end -> String.format(Locale.GERMAN,string("public_schedule_range"),start,end) }).joinToString("\t")
                        }
                        assertEquals(name, expected, actual)
                        count++
                    }
                    else -> error("Unbekannter gemeinsamer Fall")
                }
            }
        }
        assertEquals(13,count)
    }
}