package de.solvex.radiomischwerk.feature.playback

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

object PlaybackServiceState {
    private val mutableSnapshot = MutableStateFlow(PlaybackSnapshot())
    val snapshot: StateFlow<PlaybackSnapshot> = mutableSnapshot

    fun publish(snapshot: PlaybackSnapshot) {
        mutableSnapshot.value = snapshot
    }
}
