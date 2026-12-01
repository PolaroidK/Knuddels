package de.solvex.radiomischwerk.feature.playback

import android.content.Context
import com.google.android.gms.wearable.DataMap
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import de.solvex.radiomischwerk.data.station.StationRepository
import de.solvex.radiomischwerk.model.PlayerDisplayStatusMapper
import de.solvex.radiomischwerk.model.WearDataContract
import de.solvex.radiomischwerk.model.broadcastHeading
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/** Spiegelt den aktuellen Playerzustand des Smartphones an die gekoppelte Wear-App. */
class WearPlayerStateSync(context: Context, repository: StationRepository) {
    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    init {
        scope.launch {
            combine(repository.snapshot, PlaybackServiceState.snapshot) { station, playback ->
                WearDataContract.PlayerState(
                    status = PlayerDisplayStatusMapper.map(
                        stationStatus = station.status,
                        hasStationUpdate = station.updatedAtEpochMillis != null,
                        playbackPhase = playback.phase,
                        networkLost = playback.networkLost,
                    ),
                    wantsPlayback = playback.wantsPlayback,
                    track = station.track,
                    heading = broadcastHeading(null, station.mode, null),
                )
            }.collect(::publish)
        }
    }

    private fun publish(state: WearDataContract.PlayerState) {
        val request = PutDataMapRequest.create(WearDataContract.PLAYER_STATE_PATH).apply {
            WearDataContract.writePlayerState(DataMapWriter(dataMap), state, System.currentTimeMillis())
        }.asPutDataRequest().setUrgent()
        Wearable.getDataClient(appContext).putDataItem(request)
    }

    fun close() = scope.cancel()
}

private class DataMapWriter(private val map: DataMap) : WearDataContract.Writer {
    override fun putString(key: String, value: String) = map.putString(key, value)
    override fun putBoolean(key: String, value: Boolean) = map.putBoolean(key, value)
    override fun putInt(key: String, value: Int) = map.putInt(key, value)
    override fun putLong(key: String, value: Long) = map.putLong(key, value)
}
