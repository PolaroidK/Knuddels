package de.solvex.radiomischwerk.data.station

import android.content.Context
import de.solvex.radiomischwerk.model.PublicDataState
import de.solvex.radiomischwerk.model.PublicSchedule
import de.solvex.radiomischwerk.model.PublicTeam
import de.solvex.radiomischwerk.model.PublicPageContent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.*

internal data class PublicRadioCacheSnapshot(
    val team: PublicDataState<PublicTeam>? = null,
    val weeks: Map<String, PublicDataState<PublicSchedule>> = emptyMap(),
    val pages: Map<String, PublicPageContent> = emptyMap(),
)

internal interface PublicRadioCache {
    suspend fun load(): PublicRadioCacheSnapshot
    suspend fun save(snapshot: PublicRadioCacheSnapshot)
}

internal object EmptyPublicRadioCache : PublicRadioCache {
    override suspend fun load() = PublicRadioCacheSnapshot()
    override suspend fun save(snapshot: PublicRadioCacheSnapshot) = Unit
}

internal class PreferencesPublicRadioCache(context: Context, name: String = "public_radio_cache_v1", private val photoEmulator: PublicPhotoEmulator? = null) : PublicRadioCache {
    private val preferences = context.getSharedPreferences(name, Context.MODE_PRIVATE)
    override suspend fun load(): PublicRadioCacheSnapshot = withContext(Dispatchers.IO) {
        preferences.getString("snapshot", null)?.let { PublicRadioCacheCodec.decode(it, photoEmulator) } ?: PublicRadioCacheSnapshot()
    }
    override suspend fun save(snapshot: PublicRadioCacheSnapshot) = withContext(Dispatchers.IO) {
        check(preferences.edit().putString("snapshot", PublicRadioCacheCodec.encode(snapshot)).commit())
    }
}

/** Öffentliche Vertragsdaten im Cacheformat 3. */
internal object PublicRadioCacheCodec {
    fun encode(snapshot: PublicRadioCacheSnapshot): String = json(mapOf(
        "version" to 3,
        "pages" to snapshot.pages.values.map(PublicContentParser::encode),
        "team" to snapshot.team?.let { state -> state.data?.let { team -> mapOf(
            "updatedAt" to state.updatedAtEpochMillis, "ready" to team.ready, "revision" to team.revision,
            "profileRevision" to team.profileRevision,
            "contentRevision" to team.contentRevision,
            "profiles" to team.profiles?.map { mapOf("id" to it.id, "nick" to it.nick,
                "functions" to it.functions, "gender" to it.gender, "about" to it.about,
                "music" to it.music, "photo" to it.photo,
                "aboutContent" to it.aboutContent?.let(PublicContentParser::encode),
                "musicContent" to it.musicContent?.let(PublicContentParser::encode)) },
        ) } },
        "weeks" to snapshot.weeks.values.mapNotNull { state -> state.data?.let { week -> mapOf(
            "updatedAt" to state.updatedAtEpochMillis, "week" to week.week, "ready" to week.ready,
            "revision" to week.revision, "entries" to week.entries.map { mapOf("id" to it.id,
                "date" to it.date, "start" to it.start, "end" to it.end, "kind" to it.kind,
                "timing" to it.timing, "moderator" to it.moderator, "topic" to it.topic, "until" to it.until) },
        ) } },
    )).toString()

    fun decode(text: String, photoEmulator: PublicPhotoEmulator? = null): PublicRadioCacheSnapshot {
        // Strukturierte Textläufe benötigen mehr JSON-Platz als der frühere reine Klartextcache.
        require(text.length <= 8_388_608)
        val root = Json.parseToJsonElement(text).plain() as? Map<*, *> ?: error("Ungültiger Cache")
        val version = root["version"] as? Long
        // Nur das seit 1.0 geschriebene Format 3; alles andere ist ein ungültiger Cache.
        require(version == 3L)
        val team = (root["team"] as? Map<*, *>)?.let { saved ->
            PublicDataState(data = PublicRadioResponseParser.team(saved, photoEmulator), updatedAtEpochMillis = timestamp(saved), fromCache = true)
        }
        val weeks = (root["weeks"] as? List<*> ?: error("Ungültige Wochen")).also { require(it.size <= 3) }.map { item ->
            val data = item as? Map<*, *> ?: error("Ungültige Woche")
            val week = data["week"] as? String ?: error("Ungültige Woche")
            week to PublicDataState(data = PublicRadioResponseParser.schedule(data, week),
                updatedAtEpochMillis = timestamp(data), fromCache = true)
        }
        require(weeks.map { it.first }.distinct().size == weeks.size)
        val pages = (root["pages"] as? List<*>).orEmpty().also { require(it.size <= 6) }.map {
            val data = it as? Map<*, *> ?: error("Ungültige Seitentexte")
            val id = data["pageId"] as? String ?: error("Ungültige Seite")
            id to PublicContentParser.page(data, id)
        }.also { require(it.map { page -> page.first }.distinct().size == it.size) }.toMap()
        return PublicRadioCacheSnapshot(team, weeks.toMap(), pages)
    }

    private fun timestamp(data: Map<*, *>) = (data["updatedAt"] as? Long ?: error("Ungültiger Zeitpunkt")).also { require(it > 0) }
    private fun json(value: Any?): JsonElement = when (value) {
        null -> JsonNull
        is Map<*, *> -> JsonObject(value.entries.associate { it.key.toString() to json(it.value) })
        is List<*> -> JsonArray(value.map(::json))
        is Boolean -> JsonPrimitive(value)
        is Number -> JsonPrimitive(value)
        else -> JsonPrimitive(value.toString())
    }
    internal fun JsonElement.plain(): Any? = when (this) {
        JsonNull -> null
        is JsonObject -> entries.associate { it.key to it.value.plain() }
        is JsonArray -> map { it.plain() }
        is JsonPrimitive -> if (isString) content else booleanOrNull ?: longOrNull ?: doubleOrNull ?: error("Ungültiger Wert")
    }
}
