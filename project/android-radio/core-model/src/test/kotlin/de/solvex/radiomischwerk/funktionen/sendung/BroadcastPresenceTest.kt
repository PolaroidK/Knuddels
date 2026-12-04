package de.solvex.radiomischwerk.funktionen.sendung

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.*
import org.junit.Test

class BroadcastPresenceTest {
    @Test fun freshAutoDjConfirmationSurvivesMissingOrExpiredStudioStatus() {
        val now = 100_000L
        val status = WishboxStatus(false, true, "Vorherige Moderation", "Altes Thema", now, now,
            validUntilEpochMillis = now - 1)
        for (studio in listOf(null, status, status.copy(updatedAtEpochMillis = now - 46_000))) {
            assertEquals(BroadcastPresence(BroadcastMode.AUTODJ), broadcastPresence(studio, now, now))
            assertFalse(WishboxFreshness.isOpen(studio, now))
        }
        assertEquals(BroadcastMode.UNKNOWN, broadcastPresence(null, now, now - 46_000).mode)
        assertEquals(BroadcastMode.UNKNOWN, broadcastPresence(null, now, now + 31_000).mode)
        val live = status.copy(validUntilEpochMillis = now + 20_000)
        assertEquals(BroadcastPresence(BroadcastMode.LIVE, "Vorherige Moderation", "Altes Thema"),
            broadcastPresence(live, now, now))
    }
    @Test fun onlyFreshStatusDistinguishesLiveFromAutoDj() {
        val now = 100_000L
        val status = WishboxStatus(true, true, " Teststudio ", "Thema", now, now)
        assertEquals(BroadcastPresence(BroadcastMode.LIVE, "Teststudio", "Thema"), broadcastPresence(status, now))
        assertEquals(BroadcastMode.AUTODJ, broadcastPresence(status.copy(onAir = false), now).mode)
        assertEquals(BroadcastMode.UNKNOWN, broadcastPresence(null, now).mode)
        assertEquals(BroadcastMode.UNKNOWN, broadcastPresence(status.copy(updatedAtEpochMillis = now - 46_000), now).mode)
        assertEquals(BroadcastMode.UNKNOWN, broadcastPresence(status.copy(updatedAtEpochMillis = now + 31_000), now).mode)
    }
}
