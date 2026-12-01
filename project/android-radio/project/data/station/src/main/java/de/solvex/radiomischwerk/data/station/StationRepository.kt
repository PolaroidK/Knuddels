package de.solvex.radiomischwerk.data.station

import de.solvex.radiomischwerk.model.StationSnapshot
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import kotlinx.coroutines.flow.StateFlow

interface StationRepository {
    val snapshot: StateFlow<StationSnapshot>
    val history: StateFlow<TrackHistorySnapshot>

    suspend fun refreshStatus()

    fun setScreenVisible(visible: Boolean)

    fun setPlaybackWanted(wanted: Boolean)

    fun startObserving()

    fun stopObserving()
}
