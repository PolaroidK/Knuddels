package de.solvex.radiomischwerk.data.station

import de.solvex.radiomischwerk.model.TrackHistoryEntry
import de.solvex.radiomischwerk.model.TrackMetadata
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.longOrNull

internal object TrackHistoryParser {
    private const val maxEntries = 10
    private val ignoredTitles = setOf("mischwerk dein radio", "dein mix auf mischwerk")
    private val whitespace = Regex("\\s+")

    fun parse(response: String, nowMillis: Long): List<TrackHistoryEntry> {
        val rows = Json.parseToJsonElement(response) as? JsonArray
            ?: throw IllegalArgumentException("Titelhistorie ist keine Liste")
        require(rows.size <= 10_000) { "Titelhistorie ist zu groß" }
        return rows.mapNotNull { element ->
            val row = element as? JsonObject ?: return@mapNotNull null
            val timestamp = (row["timestamp"] as? JsonPrimitive)
                ?.takeUnless { it.isString }?.longOrNull ?: return@mapNotNull null
            if (timestamp <= 0 || timestamp > nowMillis / 1_000) return@mapNotNull null
            val metadata = row["metadata"] as? JsonObject ?: return@mapNotNull null
            val text = (metadata["song"] as? JsonPrimitive)
                ?.takeIf { it.isString }?.contentOrNull?.trim() ?: return@mapNotNull null
            val normalized = text.replace(whitespace, " ").lowercase(java.util.Locale.ROOT)
            if (text.isEmpty() || text.length > 2_000 || normalized == "unknown" || normalized in ignoredTitles) {
                return@mapNotNull null
            }
            // Die Rohquelle kombiniert Interpret und Titel mit dem ersten „ - “.
            // Weitere Bindestriche im Titel bleiben erhalten. Ohne Trennzeichen bleibt der Interpret unbekannt.
            val separator = text.indexOf(" - ")
            val track = if (separator > 0 && separator + 3 < text.length) {
                TrackMetadata(title = text.substring(separator + 3).trim(), artist = text.substring(0, separator).trim())
            } else {
                TrackMetadata(title = text, artist = "")
            }
            // Die öffentliche Quelle enthält keine historische DJ-Zuordnung.
            TrackHistoryEntry(timestampEpochSeconds = timestamp, track = track)
        }.distinct().sortedByDescending { it.timestampEpochSeconds }.take(maxEntries)
    }
}
