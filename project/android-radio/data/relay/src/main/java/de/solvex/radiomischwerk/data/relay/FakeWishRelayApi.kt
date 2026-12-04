package de.solvex.radiomischwerk.data.relay

import de.solvex.radiomischwerk.model.WishReceipt
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishSubmission
import de.solvex.radiomischwerk.model.WishboxStatus
import de.solvex.radiomischwerk.model.RadioTicker
import kotlinx.coroutines.delay

/** Steuerbarer Demo-Relay für Debug-Builds. */
class FakeWishRelayApi : WishRelayApi {
    @Volatile var wishboxOpen: Boolean = true
    @Volatile var onAir: Boolean = false
    @Volatile var moderatorNick: String? = null
    @Volatile var topic: String? = null
    @Volatile var ticker: RadioTicker? = RadioTicker("Willkommen bei Radio MischWerk. Die Mischung macht’s.")
    @Volatile var delayMillis: Long = 0
    @Volatile var nextError: WishRelayException.Code? = null
    @Volatile var nextRetryAfterSeconds: Long = 30

    private val submissions = linkedMapOf<String, WishStatus>()

    override suspend fun getStatus(): WishboxStatus {
        waitAndMaybeFail()
        val now = System.currentTimeMillis()
        return WishboxStatus(wishboxOpen, onAir, moderatorNick, topic, now, now, ticker)
    }

    override suspend fun submitWish(submission: WishSubmission): WishReceipt {
        waitAndMaybeFail()
        if (!wishboxOpen) throw WishRelayException(WishRelayException.Code.CLOSED, "Die Wunschbox ist deaktiviert.")
        submissions[submission.submissionId]?.let {
            return WishReceipt(true, "Dein Musikwunsch wurde bereits entgegengenommen.", submission.submissionId)
        }
        submissions[submission.submissionId] = WishStatus(WishState.QUEUED, submissions.size + 1)
        return WishReceipt(true, "Dein Musikwunsch wurde an die Moderation gesendet.", submission.submissionId)
    }

    override suspend fun getWishStatus(submissionId: String): WishStatus {
        waitAndMaybeFail()
        return submissions[submissionId] ?: WishStatus(WishState.PENDING)
    }

    private suspend fun waitAndMaybeFail() {
        if (delayMillis > 0) delay(delayMillis)
        val error = nextError ?: return
        nextError = null
        val code = error
        throw WishRelayException(
            code,
            when (code) {
                WishRelayException.Code.CLOSED -> "Die Wunschbox ist deaktiviert."
                WishRelayException.Code.INVALID -> "Der Wunsch konnte nicht geprüft werden."
                WishRelayException.Code.RATE_LIMITED -> "Bitte warte, bevor du erneut sendest."
                WishRelayException.Code.UNAVAILABLE -> "Die Wunschbox ist vorübergehend nicht erreichbar."
                WishRelayException.Code.INVALID_RESPONSE -> "Die Relay-Antwort ist ungültig."
            },
            if (code == WishRelayException.Code.RATE_LIMITED) nextRetryAfterSeconds else null,
        )
    }
}
