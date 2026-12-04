package de.solvex.radiomischwerk.model

data class BroadcastPresence(val mode: BroadcastMode, val moderator: String? = null, val topic: String? = null)

/** Senderbetrieb und tatsächliches Audio auf dem Gerät bleiben voneinander unabhängig. */
fun broadcastPresence(status: WishboxStatus?, nowMillis: Long, autoDjUpdatedAtEpochMillis: Long? = null): BroadcastPresence {
    if (status == null || !WishboxFreshness.isFresh(status.updatedAtEpochMillis, nowMillis) ||
        status.validUntilEpochMillis?.let { it <= nowMillis } == true) {
        // Ein eigener frischer Sendeservernachweis bestätigt AutoDJ auch ohne Studiomoderation.
        return BroadcastPresence(if (autoDjUpdatedAtEpochMillis?.let { WishboxFreshness.isFresh(it, nowMillis) } == true)
            BroadcastMode.AUTODJ else BroadcastMode.UNKNOWN)
    }
    return BroadcastPresence(if (status.onAir) BroadcastMode.LIVE else BroadcastMode.AUTODJ,
        status.moderatorNick?.trim()?.takeIf(String::isNotEmpty), status.topic?.trim()?.takeIf(String::isNotEmpty))
}
