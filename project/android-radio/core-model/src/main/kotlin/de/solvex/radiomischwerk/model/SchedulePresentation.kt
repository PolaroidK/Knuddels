package de.solvex.radiomischwerk.model

import java.time.LocalDate

enum class ScheduleTimeKind { ALL_DAY, RANGE }

/** Sichtbarer Tagesausschnitt mit erhaltener fachlicher Zeitart, keine neue Datenquelle. */
data class ScheduleDayRow(
    val start: Int, val end: Int, val source: PublicScheduleEntry?,
    val sourceTiming: String?, val fallback: Boolean,
) {
    val timeKind: ScheduleTimeKind get() = if (start == 0 && end == 1440 && (fallback || sourceTiming == "allDay"))
        ScheduleTimeKind.ALL_DAY else ScheduleTimeKind.RANGE
    fun timeLabel(allDay: String, range: (String, String) -> String): String =
        if (timeKind == ScheduleTimeKind.ALL_DAY) allDay else range(clock(start), clock(end))
    private fun clock(value: Int) = if (value == 1440) "00:00" else
        (value / 60).toString().padStart(2, '0') + ":" + (value % 60).toString().padStart(2, '0')
}

/** Derselbe Kalender-Minuten-Vertrag wie dayTimeline der Homepage, einschließlich offener Enden. */
fun scheduleDayRows(entries: List<PublicScheduleEntry>, date: String): List<ScheduleDayRow> {
    val dayStart = LocalDate.parse(date).toEpochDay() * 1440
    fun minutes(value: String) = value.take(2).toInt() * 60 + value.drop(3).take(2).toInt()
    val slots = entries.mapNotNull { entry ->
        val entryDay = LocalDate.parse(entry.date).toEpochDay() * 1440
        val start = entryDay + if (entry.timing == "allDay") 0 else minutes(entry.start)
        val end = when (entry.timing) {
            "allDay" -> entryDay + 1440
            "openEnd" -> entry.until ?: (entryDay + 1440)
            else -> entryDay + minutes(entry.end) + if (minutes(entry.end) < minutes(entry.start)) 1440 else 0
        }
        val clippedStart = maxOf(start, dayStart)
        val clippedEnd = minOf(end, dayStart + 1440)
        if (clippedEnd <= clippedStart) null else ScheduleDayRow((clippedStart-dayStart).toInt(), (clippedEnd-dayStart).toInt(),entry,entry.timing,false)
    }.sortedWith(compareBy({ it.start }, { it.end }))
    val result = mutableListOf<ScheduleDayRow>()
    var cursor = 0
    slots.forEach { slot ->
        if (slot.start > cursor) result += ScheduleDayRow(cursor,slot.start,null,null,true)
        val start = maxOf(cursor,slot.start)
        if (slot.end > start) result += slot.copy(start = start)
        cursor = maxOf(cursor,slot.end)
    }
    if (cursor < 1440) result += ScheduleDayRow(cursor,1440,null,null,true)
    return result
}