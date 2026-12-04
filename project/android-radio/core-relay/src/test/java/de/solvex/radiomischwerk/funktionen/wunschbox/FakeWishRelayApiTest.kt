package de.solvex.radiomischwerk.funktionen.wunschbox

import de.solvex.radiomischwerk.data.relay.*
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishSubmission
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FakeWishRelayApiTest {
    @Test fun returnsOpenStatusAndAcceptsSameIdIdempotently() = runBlocking {
        val api = FakeWishRelayApi().apply { onAir = true; moderatorNick = "MischDJ" }
        val status = api.getStatus()
        assertTrue(status.wishboxOpen)
        assertTrue(status.onAir)
        assertEquals("MischDJ", status.moderatorNick)

        val wish = WishSubmission("request_1", "Interpret – Titel", null)
        assertTrue(api.submitWish(wish).accepted)
        assertTrue(api.submitWish(wish).message.contains("bereits"))
        assertEquals(WishState.QUEUED, api.getWishStatus(wish.submissionId).state)
    }

    @Test fun exposesClosedAndRateLimitedScenarios() = runBlocking {
        val api = FakeWishRelayApi().apply { wishboxOpen = false }
        try {
            api.submitWish(WishSubmission("request_2", "Song", null))
            throw AssertionError("closed wishbox should reject")
        } catch (error: WishRelayException) {
            assertEquals(WishRelayException.Code.CLOSED, error.code)
        }
        api.nextError = WishRelayException.Code.RATE_LIMITED
        try {
            api.getStatus()
            throw AssertionError("configured failure should be returned")
        } catch (error: WishRelayException) {
            assertEquals(WishRelayException.Code.RATE_LIMITED, error.code)
            assertEquals(30L, error.retryAfterSeconds)
        }
    }
}
