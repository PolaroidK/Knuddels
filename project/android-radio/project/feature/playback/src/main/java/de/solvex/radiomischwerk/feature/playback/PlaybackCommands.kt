package de.solvex.radiomischwerk.feature.playback

import android.os.Bundle
import androidx.media3.session.SessionCommand
import de.solvex.radiomischwerk.model.SleepTimer

/**
 * Gemeinsamer Vertrag der eigenen MediaSession-Befehle zwischen [PlaybackServiceController]
 * und [RadioPlaybackService]. Aktion und Bundle-Schlüssel bleiben unverändert.
 */
internal object PlaybackCommands {
    const val TIMER_ACTION = "de.solvex.radiomischwerk.SLEEP_TIMER"
    const val KEY_TIMER_MINUTES = "minutes"
    const val KEY_TIMER_FADE_OUT = "fadeOut"

    /** Kodierung für „Timer ausschalten“. */
    const val TIMER_OFF_MINUTES = 0

    /** Fehlender Minutenwert im Bundle; wird wie jeder ungültige Wert abgelehnt. */
    const val TIMER_MINUTES_MISSING = -1

    val timerCommand: SessionCommand get() = SessionCommand(TIMER_ACTION, Bundle.EMPTY)

    /** Gewählte Timerlaufzeit; null schaltet den Timer aus. */
    data class TimerRequest(val minutes: Int?, val fadeOut: Boolean)

    fun encodeTimer(minutes: Int?, fadeOut: Boolean): Bundle = Bundle().apply {
        putInt(KEY_TIMER_MINUTES, minutes ?: TIMER_OFF_MINUTES)
        putBoolean(KEY_TIMER_FADE_OUT, fadeOut)
    }

    fun decodeTimer(args: Bundle): TimerRequest? =
        timerRequest(args.getInt(KEY_TIMER_MINUTES, TIMER_MINUTES_MISSING), args.getBoolean(KEY_TIMER_FADE_OUT))

    /** Nur „aus“ und die angebotenen Laufzeiten sind gültig; alles andere ist ein ungültiger Wert. */
    fun timerRequest(rawMinutes: Int, fadeOut: Boolean): TimerRequest? = when {
        rawMinutes == TIMER_OFF_MINUTES -> TimerRequest(null, fadeOut)
        rawMinutes in SleepTimer.minutes -> TimerRequest(rawMinutes, fadeOut)
        else -> null
    }
}
