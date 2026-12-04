package de.solvex.radiomischwerk.feature.playback

import android.content.SharedPreferences
import de.solvex.radiomischwerk.model.SleepTimer
import de.solvex.radiomischwerk.model.SleepTimerDeadline
import de.solvex.radiomischwerk.model.SleepTimerState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Dauerhafte Ablage der Timerfrist über einen Dienstneustart hinweg. */
internal interface SleepTimerStore {
    fun load(): SleepTimerDeadline?
    fun save(deadline: SleepTimerDeadline?)
}

/** Bestehende Schlüssel in playback_preferences; das Format bleibt für vorhandene Installationen erhalten. */
internal class PreferencesSleepTimerStore(private val preferences: SharedPreferences) : SleepTimerStore {
    override fun load(): SleepTimerDeadline? = preferences.getLong(KEY_DEADLINE, 0L).takeIf { it > 0 }?.let {
        SleepTimerDeadline(it, preferences.getInt(KEY_BOOT, -1), preferences.getBoolean(KEY_FADE, false),
            preferences.getInt(KEY_MINUTES, 0).takeIf { minutes -> minutes in SleepTimer.minutes })
    }

    override fun save(deadline: SleepTimerDeadline?) {
        val edit = preferences.edit()
        deadline?.let {
            edit.putLong(KEY_DEADLINE, it.elapsedMillis).putInt(KEY_BOOT, it.bootCount)
                .putBoolean(KEY_FADE, it.fadeOut).putInt(KEY_MINUTES, it.durationMinutes ?: 0)
        } ?: edit.remove(KEY_DEADLINE).remove(KEY_BOOT).remove(KEY_FADE).remove(KEY_MINUTES)
        edit.apply()
    }

    private companion object {
        const val KEY_DEADLINE = "timerDeadline"
        const val KEY_BOOT = "timerBoot"
        const val KEY_FADE = "timerFade"
        const val KEY_MINUTES = "timerMinutes"
    }
}

/**
 * Besitzt Frist, Persistenz, Wiederherstellung, Anzeige-Ticks und Ausblendverstärkung des
 * Schlaftimers. Der Wiedergabedienst wendet Lautstärke und Stopp über [Listener] an.
 */
internal class SleepTimerController(
    private val store: SleepTimerStore,
    private val now: () -> Long,
    private val bootCount: () -> Int,
    private val scope: CoroutineScope,
    private val listener: Listener,
) {
    interface Listener {
        /** Je Tick: Verstärkung anwenden; bei geänderter Anzeige zusätzlich den neuen Zustand veröffentlichen. */
        fun onTimerTick(displayChanged: Boolean)

        /** Die Frist ist abgelaufen; der Dienst beendet die Wiedergabe. */
        fun onTimerExpired()
    }

    private var deadline: SleepTimerDeadline? = null
    private var tickJob: Job? = null

    /** Zuletzt angezeigter Zustand für den Playback-Snapshot. */
    var state: SleepTimerState? = null
        private set

    /** Faktor für die App-Lautstärke; ohne Ausblendung immer 1. */
    val gain: Float get() = SleepTimer.gain(deadline, now())

    val isExpired: Boolean get() = deadline?.let { SleepTimer.remaining(it, now()) == 0L } == true

    /** Übernimmt nur eine Frist desselben Gerätestarts; andernfalls wird die Ablage geleert. */
    fun restore() {
        deadline = SleepTimer.restore(store.load(), now(), bootCount())
        if (deadline == null) store.save(null) else startTicks()
    }

    /** minutes == null schaltet den Timer aus. */
    fun configure(minutes: Int?, fadeOut: Boolean) {
        tickJob?.cancel()
        deadline = minutes?.let { SleepTimer.start(it, now(), bootCount(), fadeOut) }
        store.save(deadline)
        state = SleepTimer.state(deadline, now())
        if (deadline != null) startTicks()
    }

    fun clear() {
        tickJob?.cancel()
        tickJob = null
        deadline = null
        state = null
        store.save(null)
    }

    private fun startTicks() {
        tickJob?.cancel()
        tickJob = scope.launch {
            while (deadline != null) {
                val active = deadline ?: break
                val current = now()
                if (SleepTimer.remaining(active, current) == 0L) {
                    listener.onTimerExpired()
                    break
                }
                val display = SleepTimer.state(active, current)
                val changed = state != display
                if (changed) state = display
                listener.onTimerTick(changed)
                delay(if (display?.fading == true) FADE_TICK_MILLIS else TICK_MILLIS)
            }
        }
    }

    private companion object {
        const val TICK_MILLIS = 500L
        const val FADE_TICK_MILLIS = 100L
    }
}
