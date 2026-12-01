package de.solvex.radiomischwerk.feature.playback

import android.content.ComponentName
import android.content.Context
import android.os.Looper
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import kotlinx.coroutines.flow.StateFlow

/**
 * Sendet Befehle an [RadioPlaybackService]. Der MediaController gehört fest zum Main-Looper;
 * alle Methoden werden auf dem Main-Thread aufgerufen.
 */
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class PlaybackServiceController(context: Context) : PlaybackController {
    private val appContext = context.applicationContext
    private var controller: MediaController? = null
    private var released = false
    private var pendingAction: PendingAction? = null
    private var pendingVolume: Float? = null
    private var pendingTimer: Pair<Int?, Boolean>? = null
    private val controllerFuture: ListenableFuture<MediaController> = MediaController.Builder(
        appContext,
        SessionToken(appContext, ComponentName(appContext, RadioPlaybackService::class.java)),
    ).setApplicationLooper(Looper.getMainLooper()).buildAsync()

    override val snapshot: StateFlow<PlaybackSnapshot> = PlaybackServiceState.snapshot

    init {
        controllerFuture.addListener({
            runCatching { controllerFuture.get() }.onSuccess { connected ->
                if (released) {
                    connected.release()
                    return@onSuccess
                }
                controller = connected
                pendingVolume?.let { connected.volume = it }
                pendingVolume = null
                pendingTimer?.let { sendTimer(connected, it.first, it.second) }
                pendingTimer = null
                dispatchPendingAction()
            }
        }, appContext.mainExecutor)
    }

    override fun play() {
        pendingAction = PendingAction.PLAY
        dispatchPendingAction()
    }

    override fun stop() {
        pendingAction = PendingAction.STOP
        dispatchPendingAction()
    }

    fun togglePlayback() {
        if (snapshot.value.wantsPlayback) stop() else play()
    }

    override fun setVolume(volume: Float) {
        val requested = volume.coerceIn(0f, 1f)
        val connected = controller
        if (connected == null) pendingVolume = requested else connected.volume = requested
    }

    override fun toggleMute() {
        val old = PlaybackServiceState.snapshot.value
        setVolume(if (old.muted) old.volume else 0f)
    }

    override fun setSleepTimer(minutes: Int?, fadeOut: Boolean) {
        val connected = controller
        if (connected == null) pendingTimer = minutes to fadeOut else sendTimer(connected, minutes, fadeOut)
    }

    private fun sendTimer(connected: MediaController, minutes: Int?, fadeOut: Boolean) {
        connected.sendCustomCommand(PlaybackCommands.timerCommand, PlaybackCommands.encodeTimer(minutes, fadeOut))
    }

    /** Gibt die Verbindung frei; ein danach noch eintreffender Controller wird sofort wieder freigegeben. */
    fun release() {
        released = true
        controller = null
        MediaController.releaseFuture(controllerFuture)
    }

    private fun dispatchPendingAction() {
        val connected = controller ?: return
        when (pendingAction) {
            PendingAction.PLAY -> connected.play()
            PendingAction.STOP -> connected.stop()
            null -> Unit
        }
        pendingAction = null
    }

    private enum class PendingAction { PLAY, STOP }
}
