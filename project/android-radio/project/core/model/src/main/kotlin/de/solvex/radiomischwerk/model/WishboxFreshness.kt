package de.solvex.radiomischwerk.model

/** Gemeinsame Ablaufgrenze für Empfang und Anzeige einer Senderprojektion. */
object WishboxFreshness {
    private const val MAX_AGE_MILLIS = 45_000L
    private const val MAX_FUTURE_SKEW_MILLIS = 30_000L

    fun isFresh(updatedAtEpochMillis: Long, nowEpochMillis: Long): Boolean =
        remainingMillis(updatedAtEpochMillis, nowEpochMillis) > 0L

    fun isOpen(status: WishboxStatus?, nowEpochMillis: Long): Boolean =
        status?.wishboxOpen == true && isFresh(status.updatedAtEpochMillis, nowEpochMillis) &&
            (status.validUntilEpochMillis?.let { it > nowEpochMillis } ?: true)

    /**
     * Restgültigkeit einer Senderprojektion: das Frühere aus 45-Sekunden-Frische und einer
     * Studio-Lease (validUntil). Bei 0 ist die Projektion für Anzeige und Wunschbox abgelaufen.
     */
    fun validityRemainingMillis(status: WishboxStatus, nowEpochMillis: Long): Long {
        val fresh = remainingMillis(status.updatedAtEpochMillis, nowEpochMillis)
        val lease = status.validUntilEpochMillis?.let { (it - nowEpochMillis).coerceAtLeast(0L) } ?: return fresh
        return minOf(fresh, lease)
    }

    fun remainingMillis(updatedAtEpochMillis: Long, nowEpochMillis: Long): Long {
        if (updatedAtEpochMillis <= 0L || updatedAtEpochMillis - nowEpochMillis > MAX_FUTURE_SKEW_MILLIS) return 0L
        return (MAX_AGE_MILLIS - (nowEpochMillis - updatedAtEpochMillis) + 1L).coerceAtLeast(0L)
    }
}
