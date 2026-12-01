package de.solvex.radiomischwerk

import de.solvex.radiomischwerk.model.*
import java.time.YearMonth
import java.time.ZoneId
import kotlinx.coroutines.flow.MutableStateFlow

/** Ausschließlich synthetische Instrumentationsdaten; keine Firebase-Bewertungen. */
class FakeSongRatingsRepository : SongRatingsRepository {
    override val state = MutableStateFlow(SongRatingsState(visibility = ChartsVisibility.VISIBLE,
        recent = RecentSongRatings(YearMonth.now(ZoneId.of("Europe/Berlin")).toString(), System.currentTimeMillis(),
            (0 until 10).map { index -> RatedSong((index + 1).toString(16).repeat(64), "Beispielsong ${index + 1}",
                "Beispielband ${index + 1}", 1_793_966_400L - index * 180, if (index == 0) 3 else 0) })))
    var votes = 0
    override fun setForeground(visible: Boolean) = Unit
    override fun setPageVisible(visible: Boolean) = Unit
    override fun refresh() = Unit
    override fun rate(songId: String, stars: Int) {
        votes++
        val current = state.value
        val recent = checkNotNull(current.recent)
        state.value = current.copy(recent = recent.copy(songs = recent.songs.map {
            if (it.id == songId) it.copy(stars = stars) else it
        }))
    }
    override fun retry(songId: String) = Unit
}
