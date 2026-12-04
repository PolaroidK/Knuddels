package de.solvex.radiomischwerk.model

data class SleepTimerDeadline(val elapsedMillis: Long, val bootCount: Int, val fadeOut: Boolean, val durationMinutes: Int? = null)
data class SleepTimerState(val deadlineElapsedMillis: Long, val remainingSeconds: Long, val fadeOut: Boolean, val fading: Boolean, val durationMinutes: Int? = null)

object SleepTimer {
    val minutes = listOf(15, 30, 60)
    const val fadeMillis = 10_000L
    fun start(minutes: Int, now: Long, bootCount: Int, fadeOut: Boolean): SleepTimerDeadline {
        require(minutes in this.minutes && now >= 0 && now <= Long.MAX_VALUE - 3_600_000)
        return SleepTimerDeadline(now + minutes * 60_000L, bootCount, fadeOut, minutes)
    }
    fun restore(saved: SleepTimerDeadline?, now: Long, bootCount: Int): SleepTimerDeadline? = saved?.takeIf {
        bootCount >= 0 && it.bootCount == bootCount && it.elapsedMillis > now && it.elapsedMillis - now <= 3_600_000
    }
    fun remaining(deadline: SleepTimerDeadline, now: Long) = (deadline.elapsedMillis - now).coerceAtLeast(0)
    fun gain(deadline: SleepTimerDeadline?, now: Long): Float = if (deadline?.fadeOut == true)
        (remaining(deadline, now).toFloat() / fadeMillis).coerceIn(0f, 1f) else 1f
    fun state(deadline: SleepTimerDeadline?, now: Long): SleepTimerState? = deadline?.let {
        val remaining = remaining(it, now)
        SleepTimerState(it.elapsedMillis, (remaining + 999) / 1000, it.fadeOut, it.fadeOut && remaining <= fadeMillis, it.durationMinutes)
    }
}
