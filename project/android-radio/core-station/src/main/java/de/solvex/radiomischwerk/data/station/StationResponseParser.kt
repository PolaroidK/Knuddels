package de.solvex.radiomischwerk.data.station

import de.solvex.radiomischwerk.model.BroadcastMode
import de.solvex.radiomischwerk.model.StationStatus
import de.solvex.radiomischwerk.model.TrackMetadata
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

internal object StationResponseParser {
    private const val streamId = 1
    private const val streamPath = "/stream"
    private const val serverUrl = "https://mischwerk.spcast.eu"

    fun status(response: String): StationStatus = try {
        checkedStatus(response)
    } catch (_: Exception) {
        StationStatus.UNKNOWN
    }

    private fun checkedStatus(response: String): StationStatus {
        val root = parseObject(response)
        if (root["error"] != null || root["status"]?.stringValue() == "error") {
            throw IllegalArgumentException("Senderstatus enthält einen Fehler")
        }

        val streams = root["streams"] as? JsonArray
            ?: throw IllegalArgumentException("Statistik enthält keine Streamliste")
        val totalStreams = root["totalstreams"]?.intValue()
            ?: throw IllegalArgumentException("Gesamtzahl der Streams fehlt")
        val activeStreams = root["activestreams"]?.intValue()
            ?: throw IllegalArgumentException("Zahl aktiver Streams fehlt")
        val listeners = root["currentlisteners"]?.intValue()

        if (totalStreams < streams.size || activeStreams < 0 || activeStreams > totalStreams) {
            throw IllegalArgumentException("Ungültige Streamstatistik")
        }
        if (streams.isEmpty() && totalStreams == 0 && activeStreams == 0 && listeners == 0) {
            return StationStatus.PAUSED
        }

        val entries = streams.map { it as? JsonObject
            ?: throw IllegalArgumentException("Ungültiger Statistikeintrag") }
        entries.forEach { entry ->
            val streamStatus = entry["streamstatus"]?.intValue()
            val backupStatus = entry["backupstatus"]?.intValue()
            if (streamStatus !in 0..1 || backupStatus !in 0..1) {
                throw IllegalArgumentException("Ungültiger Status in der Streamstatistik")
            }
        }
        val activeCount = entries.count { entry ->
            entry["streamstatus"]?.intValue() == 1 || entry["backupstatus"]?.intValue() == 1
        }
        if (activeCount != activeStreams) {
            throw IllegalArgumentException("Widersprüchliche Zahl aktiver Streams")
        }

        val matching = entries.filter { it["id"]?.intValue() == streamId }
        if (matching.size != 1) {
            throw IllegalArgumentException("Der MischWerk-Stream fehlt oder ist doppelt")
        }
        val stream = matching.single()
        if (stream["streampath"]?.stringValue() != streamPath ||
            stream["serverurl"]?.stringValue() != serverUrl
        ) {
            throw IllegalArgumentException("Statistik gehört nicht zum MischWerk-Stream")
        }

        val streamStatus = stream["streamstatus"]?.intValue()
            ?: throw IllegalArgumentException("Streamstatus fehlt")
        val backupStatus = stream["backupstatus"]?.intValue()
            ?: throw IllegalArgumentException("Backupstatus fehlt")
        if (streamStatus !in 0..1 || backupStatus !in 0..1 ||
            (activeStreams == 0 && (streamStatus == 1 || backupStatus == 1))
        ) {
            throw IllegalArgumentException("Widersprüchlicher Status des MischWerk-Streams")
        }
        return if (streamStatus == 1 || backupStatus == 1) StationStatus.ONLINE else StationStatus.PAUSED
    }

    internal data class CurrentTrackProjection(val track: TrackMetadata?, val authoritative: Boolean)

    fun publicCurrentTrack(response: String, nowMillis: Long = System.currentTimeMillis()): TrackMetadata? =
        publicCurrentTrackProjection(response, nowMillis).track

    fun publicCurrentTrackProjection(response: String, nowMillis: Long): CurrentTrackProjection {
        val root = parseElement(response) as? JsonObject
            ?: throw IllegalArgumentException("Titelantwort ist kein Objekt")
        if (root["error"] != null) throw IllegalArgumentException("Titelantwort enthält einen Fehler")
        val updatedAt = root["currentTrackUpdatedAt"]?.longValue() ?: 0L
        if (updatedAt <= 0 || nowMillis - updatedAt > 6 * 60 * 60 * 1000L || updatedAt - nowMillis > 30_000L) {
            return CurrentTrackProjection(null, false)
        }
        val origin = root["currentTrackOrigin"]?.stringValue()
        if (origin == "offline") return CurrentTrackProjection(null, true)
        if (origin != "live" && origin != "autodj") return CurrentTrackProjection(null, false)
        val title = root["currentSong"]?.nullableStringValue("currentSong").orEmpty().trim()
        val artist = root["currentArtist"]?.nullableStringValue("currentArtist").orEmpty().trim()
        val track = if (title.isEmpty() && artist.isEmpty()) null else TrackMetadata(title = title, artist = artist)
        return CurrentTrackProjection(track, true)
    }

    /** Aktueller Encodertext des verifizierten Streams; unabhängig von der Titelhistorie. */
    fun currentStreamTrack(response: String): TrackMetadata? {
        if (checkedStatus(response) != StationStatus.ONLINE) return null
        val root = parseObject(response)
        val stream = (root["streams"] as JsonArray).map { it as JsonObject }
            .single { it["id"]?.intValue() == streamId }
        val text = stream["songtitle"]?.nullableStringValue("songtitle")?.trim().orEmpty()
        if (text.isEmpty() || text.equals("unknown", ignoreCase = true) ||
            text.equals(stream["servertitle"]?.stringValue(), ignoreCase = true)) return null
        require(text.length <= 2_000 && text.none(Char::isISOControl)) { "Ungültiger aktueller Streamtitel" }
        val separator = text.indexOf(" - ")
        val track = if (separator > 0 && separator + 3 < text.length) {
            TrackMetadata(title = text.substring(separator + 3).trim(), artist = text.substring(0, separator).trim())
        } else TrackMetadata(title = text, artist = "")
        require(track.title.length <= 200 && track.artist.length <= 200) { "Aktueller Streamtitel ist zu lang" }
        return track
    }

    fun broadcastMode(response: String): BroadcastMode = when (response.trim()) {
        "live" -> BroadcastMode.LIVE
        "autodj" -> BroadcastMode.AUTODJ
        else -> BroadcastMode.UNKNOWN
    }

    private fun parseObject(response: String): JsonObject = parseElement(response) as? JsonObject
        ?: throw IllegalArgumentException("JSON-Antwort ist kein Objekt")

    private fun parseElement(response: String): JsonElement = try {
        Json.parseToJsonElement(response)
    } catch (error: Exception) {
        throw IllegalArgumentException("Ungültige JSON-Antwort", error)
    }

    private fun JsonElement.stringValue(): String? = (this as? JsonPrimitive)
        ?.takeIf { it.isString }
        ?.contentOrNull

    private fun JsonElement.intValue(): Int? = (this as? JsonPrimitive)
        ?.takeIf { !it.isString }
        ?.intOrNull

    private fun JsonElement.longValue(): Long? = (this as? JsonPrimitive)
        ?.takeIf { !it.isString }
        ?.contentOrNull
        ?.toLongOrNull()

    private fun JsonElement.nullableStringValue(field: String): String? {
        if (this == kotlinx.serialization.json.JsonNull) return null
        val primitive = this as? JsonPrimitive
            ?: throw IllegalArgumentException("$field ist kein Text")
        if (!primitive.isString) throw IllegalArgumentException("$field ist kein Text")
        return primitive.contentOrNull
    }
}
