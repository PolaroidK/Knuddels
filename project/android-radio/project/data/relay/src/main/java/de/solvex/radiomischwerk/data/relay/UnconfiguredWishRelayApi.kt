package de.solvex.radiomischwerk.data.relay

import de.solvex.radiomischwerk.model.WishReceipt
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishSubmission
import de.solvex.radiomischwerk.model.WishboxStatus

object UnconfiguredWishRelayApi : WishRelayApi {
    private fun unavailable(): Nothing = throw WishRelayException(
        WishRelayException.Code.UNAVAILABLE,
        "Das Wunsch-Relay ist noch nicht konfiguriert.",
    )

    override suspend fun getStatus(): WishboxStatus = unavailable()
    override suspend fun submitWish(submission: WishSubmission): WishReceipt = unavailable()
    override suspend fun getWishStatus(submissionId: String): WishStatus = unavailable()
}
