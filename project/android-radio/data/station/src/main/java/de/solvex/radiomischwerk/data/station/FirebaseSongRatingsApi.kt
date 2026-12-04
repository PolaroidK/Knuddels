package de.solvex.radiomischwerk.data.station

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.functions.FirebaseFunctions
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId

/** Vorhandene gemeinsame Web-/Android-Callables; keine eigene Stimmensammlung. */
class FirebaseSongRatingsApi(
    app: FirebaseApp,
    region: String,
    authEmulatorHost: String? = null,
    authEmulatorPort: Int = 9099,
    functionsEmulatorHost: String? = null,
    functionsEmulatorPort: Int = 5001,
    private val authenticate: (suspend () -> Unit)? = null,
) : SongRatingsApi {
    private val auth = FirebaseAuth.getInstance(app)
    private val functions = FirebaseFunctions.getInstance(app, region)
    private val authentication = Mutex()

    init {
        authEmulatorHost?.takeIf(String::isNotBlank)?.let { auth.useEmulator(it, authEmulatorPort) }
        functionsEmulatorHost?.takeIf(String::isNotBlank)?.let { functions.useEmulator(it, functionsEmulatorPort) }
    }

    override suspend fun getVisibility() = SongRatingsResponseParser.visibility(call("getSongRatingSettings"))
    override suspend fun getRecent() = SongRatingsResponseParser.recent(call("getRecentSongRatings"))
    override suspend fun submit(command: SongRatingCommand): SongRatingReceipt {
        val result = call("submitSongRating", mapOf("commandId" to command.commandId, "month" to command.month,
            "songId" to command.songId, "stars" to command.stars))
        return SongRatingsResponseParser.receipt(result, command)
    }

    private suspend fun call(name: String, data: Map<String, Any> = emptyMap()): Map<*, *> = withTimeout(10_000) {
        if (name == "submitSongRating") {
            if (authenticate != null) authenticate.invoke()
            else authentication.withLock { if (auth.currentUser == null) auth.signInAnonymously().await() }
        }
        functions.getHttpsCallable(name).call(data).await().data as? Map<*, *> ?: error("Ungültige Bewertungsantwort")
    }
}

internal object SongRatingsResponseParser {
    fun visibility(data: Map<*, *>): Boolean = data["visible"] as? Boolean ?: error("Ungültige Sichtbarkeit")
    fun recent(data: Map<*, *>): RecentSongRatings {
        val month = data.text("month").also { require(MONTH.matches(it)) }
        val time = data.number("serverTime").also { require(it > 0) }
        require(YearMonth.from(Instant.ofEpochMilli(time).atZone(ZoneId.of("Europe/Berlin"))).toString() == month)
        val songs = (data["songs"] as? List<*> ?: error("Ungültige Songliste")).also { require(it.size <= 10) }.map { raw ->
            val song = raw as? Map<*, *> ?: error("Ungültiger Song")
            RatedSong(song.text("id").also { require(ID.matches(it)) }, song.text("title").also { require(it.isNotBlank() && it.length <= 1000) },
                song.text("artist").also { require(it.length <= 1000) }, song.number("timestamp").also { require(it > 0 && it <= time / 1000) },
                song.number("stars").also { require(it in 0..5) }.toInt())
        }
        require(songs.map { it.id }.distinct().size == songs.size)
        return RecentSongRatings(month, time, songs)
    }
    fun receipt(data: Map<*, *>, command: SongRatingCommand): SongRatingReceipt {
        require(data["saved"] == true && data["month"] == command.month && data["songId"] == command.songId &&
            data.number("stars") == command.stars.toLong())
        return SongRatingReceipt(command.month, command.songId, command.stars)
    }
    private fun Map<*, *>.text(key: String) = this[key] as? String ?: error("Ungültiges Feld $key")
    private fun Map<*, *>.number(key: String): Long {
        val raw = this[key] as? Number ?: error("Ungültiges Feld $key")
        return raw.toLong().also { require(raw.toDouble().isFinite() && raw.toDouble() == it.toDouble() && it in 0..9_007_199_254_740_991L) }
    }
    private val ID = Regex("[a-f0-9]{64}")
    private val MONTH = Regex("[0-9]{4}-(?:0[1-9]|1[0-2])")
}
