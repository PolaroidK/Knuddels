package de.solvex.radiomischwerk.funktionen.wunschbox

import de.solvex.radiomischwerk.feature.wishbox.*
import de.solvex.radiomischwerk.data.relay.FakeWishRelayApi
import de.solvex.radiomischwerk.data.relay.WishRelayApi
import de.solvex.radiomischwerk.data.relay.WishRelayException
import de.solvex.radiomischwerk.model.WishboxStatus
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WishboxStatusRefreshTest {
    @Test fun failedRefreshClearsPreviouslyOpenStatus() = runBlocking {
        val api = FakeWishRelayApi()
        var displayed: WishboxStatus? = api.getStatus()
        assertTrue(displayed?.wishboxOpen == true)
        api.nextError = WishRelayException.Code.UNAVAILABLE
        val error = refreshWishboxStatus(api) { displayed = it }
        assertTrue(error is WishRelayException)
        assertNull(displayed)
        assertFalse(displayed?.wishboxOpen == true)
    }

    @Test fun successfulRefreshPublishesCurrentState() = runBlocking {
        val api = FakeWishRelayApi().apply { wishboxOpen = false }
        var displayed: WishboxStatus? = null
        assertNull(refreshWishboxStatus(api) { displayed = it })
        assertFalse(displayed!!.wishboxOpen)
    }

    @Test fun cancellationDoesNotPublishAnErrorState() = runBlocking {
        val api = object : WishRelayApi by FakeWishRelayApi() {
            override suspend fun getStatus(): WishboxStatus = throw CancellationException()
        }
        var published = false
        try {
            refreshWishboxStatus(api) { published = true }
            throw AssertionError("Abbruch muss weitergegeben werden")
        } catch (_: CancellationException) {
            assertFalse(published)
        }
    }
}
