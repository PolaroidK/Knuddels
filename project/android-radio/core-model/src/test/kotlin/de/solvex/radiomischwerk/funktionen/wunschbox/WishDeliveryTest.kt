package de.solvex.radiomischwerk.funktionen.wunschbox

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.assertEquals
import org.junit.Test

class WishDeliveryTest {
    private val deadline = 1_794_004_617_830L

    @Test fun pendingRemainsUntilDeadline() {
        assertEquals(WishState.PENDING, WishStatus(WishState.PENDING, deliveryDeadlineEpochMillis = deadline)
            .withDeliveryTimeout(deadline - 1).state)
    }

    @Test fun unacknowledgedWishFailsAtDeadlineEvenWithoutNewServerResponse() {
        assertEquals(WishStatus(WishState.DISCARDED), WishStatus(WishState.PENDING, deliveryDeadlineEpochMillis = deadline)
            .withDeliveryTimeout(deadline))
    }

    @Test fun acknowledgementEndsDeliveryTimeoutAndPreservesPosition() {
        for (state in listOf(WishState.RECEIVED, WishState.QUEUED, WishState.PREPARING, WishState.PLAYING, WishState.DONE, WishState.DISCARDED)) {
            val status = WishStatus(state, 2, deadline)
            assertEquals(status, status.withDeliveryTimeout(deadline + 1))
        }
    }

    @Test fun legacyStatusWithoutDeadlineIsUnchanged() {
        assertEquals(WishStatus(WishState.PENDING), WishStatus(WishState.PENDING).withDeliveryTimeout(deadline))
    }
}
