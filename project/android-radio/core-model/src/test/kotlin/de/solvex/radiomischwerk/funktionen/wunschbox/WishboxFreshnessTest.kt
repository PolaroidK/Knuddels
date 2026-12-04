package de.solvex.radiomischwerk.funktionen.wunschbox

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WishboxFreshnessTest {
    private val timestamp = 1_794_004_437_830L

    @Test fun freshProjectionHasDeadlineWithoutAnotherNetworkRead() {
        assertTrue(WishboxFreshness.isFresh(timestamp, timestamp + 20_000))
        assertEquals(25_001L, WishboxFreshness.remainingMillis(timestamp, timestamp + 20_000))
    }

    @Test fun exactly45SecondsIsStillFresh() {
        assertTrue(WishboxFreshness.isFresh(timestamp, timestamp + 45_000))
        assertEquals(1L, WishboxFreshness.remainingMillis(timestamp, timestamp + 45_000))
    }

    @Test fun studioLeaseExpiresAtItsExactDeadlineWithoutAnotherRead() {
        val status = WishboxStatus(true, true, "Prüf-DJ", "Thema", timestamp, timestamp,
            validUntilEpochMillis = timestamp + 7_000)
        assertTrue(WishboxFreshness.isOpen(status, timestamp + 6_999))
        assertFalse(WishboxFreshness.isOpen(status, timestamp + 7_000))
        assertEquals(BroadcastMode.UNKNOWN, broadcastPresence(status, timestamp + 7_000).mode)
    }

    @Test fun validityEndsAtEarlierOfFreshnessAndStudioLease() {
        val status = WishboxStatus(true, true, "Prüf-DJ", "Thema", timestamp, timestamp)
        assertEquals(25_001L, WishboxFreshness.validityRemainingMillis(status, timestamp + 20_000))
        val lease = status.copy(validUntilEpochMillis = timestamp + 7_000)
        assertEquals(7_000L, WishboxFreshness.validityRemainingMillis(lease, timestamp))
        assertEquals(0L, WishboxFreshness.validityRemainingMillis(lease, timestamp + 7_000))
        assertFalse(WishboxFreshness.isOpen(lease, timestamp + 7_000))
        val longLease = status.copy(validUntilEpochMillis = timestamp + 120_000)
        assertEquals(45_001L, WishboxFreshness.validityRemainingMillis(longLease, timestamp))
    }

    @Test fun moreThan45SecondsIsUnknownAndClosed() {
        assertFalse(WishboxFreshness.isFresh(timestamp, timestamp + 45_001))
        assertEquals(0L, WishboxFreshness.remainingMillis(timestamp, timestamp + 45_001))
    }

    @Test fun stoppedHeartbeatDoesNotBecomeFreshByReadingItAgain() {
        assertFalse(WishboxFreshness.isFresh(timestamp, timestamp + 120_000))
        assertFalse(WishboxFreshness.isFresh(timestamp, timestamp + 130_000))
    }

    @Test fun missingAndInvalidTimestampsAreUnknown() {
        assertFalse(WishboxFreshness.isFresh(0L, timestamp))
        assertFalse(WishboxFreshness.isFresh(-1L, timestamp))
    }

    @Test fun futureSkewIsBoundedAsBefore() {
        assertTrue(WishboxFreshness.isFresh(timestamp + 30_000, timestamp))
        assertFalse(WishboxFreshness.isFresh(timestamp + 30_001, timestamp))
    }
}
