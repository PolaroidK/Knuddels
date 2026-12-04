package de.solvex.radiomischwerk.data.station

import de.solvex.radiomischwerk.model.PublicSchedule
import de.solvex.radiomischwerk.model.PublicScheduleEntry
import de.solvex.radiomischwerk.model.PublicTeam
import de.solvex.radiomischwerk.model.PublicTeamMember
import java.net.URI
import java.time.DayOfWeek
import java.time.LocalDate

/** Derselbe öffentliche Vertrag wie in der Homepage; keine redaktionellen Kontodaten. */
internal object PublicRadioResponseParser {
    fun schedule(result: Map<*, *>, monday: String): PublicSchedule {
        require(LocalDate.parse(monday).dayOfWeek == DayOfWeek.MONDAY)
        require(result.text("week") == monday)
        val entries = result.list("entries").also { require(it.size <= 240) }.map { value ->
            val item = value.map()
            val id = when (val raw = item["id"]) {
                is String -> raw.also { require(ID.matches(it)) }
                is Number -> raw.integer().also { require(it > 0) }.toString()
                else -> error("Ungültige Sendungs-ID")
            }
            PublicScheduleEntry(id, item.text("date"), item.text("start"), item.optionalText("end").orEmpty(),
                item.text("kind"), item.text("timing"), item.text("moderator"), item.optionalText("topic"),
                item.optionalLong("until")).also { entry ->
                require(LocalDate.parse(entry.date).with(DayOfWeek.MONDAY).toString() == monday)
                require(entry.kind in setOf("live", "autodj") && entry.timing in setOf("fixed", "openEnd", "allDay"))
                require(HOUR.matches(entry.start) && (entry.timing != "fixed" || HOUR.matches(entry.end)))
                nick(entry.moderator); require((entry.topic?.length ?: 0) <= 80)
                require(entry.until?.let { it > 0 } != false)
            }
        }
        require(entries.map { it.id }.distinct().size == entries.size)
        return PublicSchedule(monday, result.flag("ready"), result.revision("revision"), entries)
    }

    fun team(result: Map<*, *>, photoEmulator: PublicPhotoEmulator? = null): PublicTeam {
        // Das Backend liefert profiles immer; ein fehlendes Feld ist eine ungültige Antwort.
        val profiles = (result["profiles"] ?: error("Profile fehlen")).let { raw ->
            (raw as? List<*> ?: error("Ungültige Profile")).also { require(it.size <= 50) }.map { value ->
                val item = value.map()
                val functions = item.list("functions").also { require(it.size <= 8) }.map {
                    (it as? String ?: error("Ungültige Funktion")).also { text -> require(text.isNotBlank() && text.length <= 40) }
                }
                PublicTeamMember(item.text("nick").also(::nick), item.text("id").also { require(PROFILE_ID.matches(it)) },
                    functions, item.text("gender").also { require(it in setOf("female", "male", "unspecified")) },
                    item.text("about").also { require(it.length <= 1200) },
                    item.text("music").also { require(it.length <= 300) },
                    item.text("photo").also { require(it.length <= 2048) }.let { photo ->
                        photo.takeIf(::allowedPhoto) ?: photoEmulator?.photo(photo).orEmpty()
                    },
                    item["aboutContent"]?.let { PublicContentParser.rich(it, 1200).also { rich -> require(rich.plain == item.text("about")) } },
                    item["musicContent"]?.let { PublicContentParser.rich(it, 300).also { rich -> require(rich.plain == item.text("music")) } })
            }.also { require(it.map { profile -> profile.id }.distinct().size == it.size) }
        }
        return PublicTeam(result.flag("ready"), result.revision("revision"), profiles,
            result.revision("profileRevision"), result["contentRevision"]?.let(PublicContentParser::number))
    }

    private fun allowedPhoto(value: String): Boolean = try {
        val uri = URI(value)
        uri.scheme == "https" && uri.host == "firebasestorage.googleapis.com" && uri.userInfo == null &&
            (uri.port == -1 || uri.port == 443) &&
            uri.rawPath.startsWith("/v0/b/radio-mischwerk.firebasestorage.app/o/team-profiles%2F") &&
            uri.rawQuery?.split('&')?.contains("alt=media") == true &&
            uri.rawQuery?.split('&')?.any { it.matches(Regex("token=[a-fA-F0-9-]{36}")) } == true
    } catch (_: Exception) { false }

    private fun Any?.map() = this as? Map<*, *> ?: error("Ungültiger Eintrag")
    private fun Map<*, *>.text(key: String) = this[key] as? String ?: error("Ungültiges Feld $key")
    private fun Map<*, *>.optionalText(key: String): String? = this[key]?.let { it as? String ?: error("Ungültiges Feld $key") }
    private fun Map<*, *>.list(key: String) = this[key] as? List<*> ?: error("Ungültige Liste $key")
    private fun Map<*, *>.flag(key: String) = this[key] as? Boolean ?: error("Ungültiges Feld $key")
    private fun Number.integer(): Long = toLong().also { require(toDouble().isFinite() && toDouble() == it.toDouble() && it in 0..9_007_199_254_740_991L) }
    private fun Map<*, *>.optionalLong(key: String): Long? = this[key]?.let { (it as? Number ?: error("Ungültiges Feld $key")).integer() }
    private fun Map<*, *>.revision(key: String): Int? = optionalLong(key)?.also { require(it <= Int.MAX_VALUE) }?.toInt()
    private fun nick(value: String) { require(value.isNotBlank() && value.length <= 50 && value.none(Char::isISOControl)) }
    private val ID = Regex("[a-zA-Z0-9_-]{1,128}")
    private val PROFILE_ID = Regex("[a-zA-Z0-9_-]{1,80}")
    private val HOUR = Regex("(?:[01]\\d|2[0-3]):00")
}
