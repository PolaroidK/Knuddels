package de.solvex.radiomischwerk.feature.playback

import android.os.Handler
import android.os.Looper
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService
import de.solvex.radiomischwerk.model.WearDataContract

/**
 * Nimmt den Wiedergabebefehl der Uhr entgegen. Der Listener-Thread übergibt sofort an den
 * Main-Thread; dort entsteht je Befehl ein eigener Controller, der nach der Ausführung freigegeben wird.
 */
class WearPlaybackCommandService : WearableListenerService() {
    override fun onMessageReceived(messageEvent: MessageEvent) {
        if (messageEvent.path != WearDataContract.PLAYBACK_TOGGLE_PATH) return
        val appContext = applicationContext
        val main = Handler(Looper.getMainLooper())
        main.post {
            WearPlaybackToggle(
                connect = { PlaybackServiceController(appContext).asToggleConnection() },
                schedule = { delayMillis, action -> main.postDelayed(action, delayMillis) },
            ).run()
        }
    }
}

/** Kurzlebige Verbindung zum Wiedergabedienst für genau einen Uhrbefehl. */
internal interface ToggleConnection {
    fun togglePlayback()
    fun release()
}

private fun PlaybackServiceController.asToggleConnection() = object : ToggleConnection {
    override fun togglePlayback() = this@asToggleConnection.togglePlayback()
    override fun release() = this@asToggleConnection.release()
}

/**
 * Führt einen Uhrbefehl aus und gibt die Verbindung danach frei. Die Freigabe wartet
 * [RELEASE_DELAY_MILLIS], damit der Dienst einen Start als Vordergrunddienst übernehmen kann,
 * bevor die Bindung endet. Fehler beim Verbinden oder Senden beenden nur diesen Befehl.
 */
internal class WearPlaybackToggle(
    private val connect: () -> ToggleConnection,
    private val schedule: (Long, () -> Unit) -> Unit,
) {
    fun run(): Boolean {
        val connection = try {
            connect()
        } catch (error: RuntimeException) {
            return false
        }
        return try {
            connection.togglePlayback()
            schedule(RELEASE_DELAY_MILLIS) { releaseSafely(connection) }
            true
        } catch (error: RuntimeException) {
            releaseSafely(connection)
            false
        }
    }

    private fun releaseSafely(connection: ToggleConnection) {
        try {
            connection.release()
        } catch (_: RuntimeException) {
            // Eine bereits getrennte Verbindung muss nicht erneut freigegeben werden.
        }
    }

    companion object {
        const val RELEASE_DELAY_MILLIS = 5_000L
    }
}
