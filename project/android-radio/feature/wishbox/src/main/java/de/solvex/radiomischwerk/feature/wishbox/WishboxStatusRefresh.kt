package de.solvex.radiomischwerk.feature.wishbox

import de.solvex.radiomischwerk.data.relay.WishRelayApi
import de.solvex.radiomischwerk.model.WishboxStatus
import kotlinx.coroutines.CancellationException

internal suspend fun refreshWishboxStatus(
    api: WishRelayApi,
    publish: (WishboxStatus?) -> Unit,
): Exception? = try {
    publish(api.getStatus())
    null
} catch (cancelled: CancellationException) {
    throw cancelled
} catch (error: Exception) {
    publish(null)
    error
}
