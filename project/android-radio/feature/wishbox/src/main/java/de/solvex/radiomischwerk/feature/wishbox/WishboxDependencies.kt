package de.solvex.radiomischwerk.feature.wishbox

import de.solvex.radiomischwerk.data.relay.WishRelayApi

interface WishboxDependencies {
    val wishRelayApi: WishRelayApi
    val wearWishStateSync: WearWishStateSync
    val wishStatusTracker: WishStatusTracker
}

/** Zentraler Schalter für die noch offene Entscheidung zur Namenspflicht. */
object WishboxSettings {
    const val displayNameRequired = false
}
