package de.solvex.radiomischwerk.feature.playback

import android.Manifest
import android.app.Application
import android.content.pm.PackageManager
import android.os.Build
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import de.solvex.radiomischwerk.data.station.StationRepository
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerDisplayStatusMapper
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.StationSnapshot
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import de.solvex.radiomischwerk.model.broadcastHeading
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

class PlayerViewModel(application: Application) : AndroidViewModel(application) {
    private val dependencies = application as PlaybackServiceDependencies
    private val stationRepository: StationRepository = dependencies.stationRepository
    private val controller = PlaybackServiceController(application)
    private val permissionHint = MutableStateFlow(false)
    private val mutablePermissionRequests = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

    val permissionRequests = mutablePermissionRequests.asSharedFlow()
    val uiModel = combine(
        stationRepository.snapshot,
        controller.snapshot,
        permissionHint,
        stationRepository.history,
    ) { station, playback, showPermissionHint, history ->
        playerUiModel(station, playback, showPermissionHint, history)
    }.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        PlayerUiModel(displayStatus = PlayerDisplayStatus.PRUEFT),
    )

    fun togglePlayback() {
        if (controller.snapshot.value.wantsPlayback) {
            controller.stop()
        } else {
            controller.play()
            val needsPermission = needsNotificationPermission()
            permissionHint.value = needsPermission
            if (needsPermission) mutablePermissionRequests.tryEmit(Unit)
        }
    }

    fun onNotificationPermissionResult(granted: Boolean) {
        permissionHint.value = !granted
    }

    fun setSleepTimer(minutes: Int?, fadeOut: Boolean) = controller.setSleepTimer(minutes, fadeOut)

    fun onStationScreenVisibilityChanged(visible: Boolean) {
        stationRepository.setScreenVisible(visible)
    }

    override fun onCleared() {
        controller.release()
        super.onCleared()
    }

    private fun needsNotificationPermission(): Boolean = Build.VERSION.SDK_INT >= 33 &&
        getApplication<Application>().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
        PackageManager.PERMISSION_GRANTED
}

internal fun playerUiModel(
    station: StationSnapshot,
    playback: PlaybackSnapshot,
    showPermissionHint: Boolean,
    history: TrackHistorySnapshot,
): PlayerUiModel = PlayerUiModel(
    displayStatus = PlayerDisplayStatusMapper.map(
        stationStatus = station.status,
        hasStationUpdate = station.updatedAtEpochMillis != null,
        playbackPhase = playback.phase,
        networkLost = playback.networkLost,
    ),
    broadcastHeading = broadcastHeading(null, station.mode, null),
    wantsPlayback = playback.wantsPlayback,
    errorCause = playback.errorCause,
    track = station.track,
    volume = playback.volume,
    muted = playback.muted,
    showNotificationPermissionHint = showPermissionHint,
    history = history,
    sleepTimer = playback.sleepTimer,
    autoDjUpdatedAtEpochMillis = station.modeUpdatedAtEpochMillis.takeIf {
        station.mode == de.solvex.radiomischwerk.model.BroadcastMode.AUTODJ
    },
)
