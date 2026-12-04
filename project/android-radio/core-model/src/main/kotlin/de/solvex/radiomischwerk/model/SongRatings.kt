package de.solvex.radiomischwerk.model

import kotlinx.coroutines.flow.StateFlow

enum class ChartsVisibility { UNKNOWN, VISIBLE, HIDDEN }
data class RatedSong(val id: String, val title: String, val artist: String, val timestamp: Long, val stars: Int)
data class RecentSongRatings(val month: String, val serverTime: Long, val songs: List<RatedSong>)
/** 1–5 bewertet den Song; 0 nimmt ausschließlich die eigene Monatswertung zurück. */
data class SongRatingCommand(val commandId: String, val month: String, val songId: String, val stars: Int)
data class SongRatingReceipt(val month: String, val songId: String, val stars: Int)
data class SongRatingAction(val proposedStars: Int, val saving: Boolean, val failed: Boolean = false)
data class SongRatingsState(
    val visibility: ChartsVisibility = ChartsVisibility.UNKNOWN,
    val recent: RecentSongRatings? = null,
    val loading: Boolean = false,
    val loadFailed: Boolean = false,
    val actions: Map<String, SongRatingAction> = emptyMap(),
)

interface SongRatingsApi {
    suspend fun getVisibility(): Boolean
    suspend fun getRecent(): RecentSongRatings
    suspend fun submit(command: SongRatingCommand): SongRatingReceipt
}

interface SongRatingsRepository {
    val state: StateFlow<SongRatingsState>
    fun setForeground(visible: Boolean)
    fun setPageVisible(visible: Boolean)
    fun refresh()
    fun rate(songId: String, stars: Int)
    fun retry(songId: String)
}

interface SongRatingsDependencies {
    val songRatingsRepository: SongRatingsRepository?
}
