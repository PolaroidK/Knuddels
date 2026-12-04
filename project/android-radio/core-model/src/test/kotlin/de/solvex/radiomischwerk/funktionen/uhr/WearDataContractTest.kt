package de.solvex.radiomischwerk.funktionen.uhr

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class WearDataContractTest {
    /** Nachbildung einer DataMap mit denselben Standardwerten der typisierten Getter. */
    private class FakeDataMap : WearDataContract.Writer, WearDataContract.Reader {
        val values = linkedMapOf<String, Any>()
        override fun putString(key: String, value: String) { values[key] = value }
        override fun putBoolean(key: String, value: Boolean) { values[key] = value }
        override fun putInt(key: String, value: Int) { values[key] = value }
        override fun putLong(key: String, value: Long) { values[key] = value }
        override fun getString(key: String) = values[key] as? String
        override fun getBoolean(key: String) = values[key] as? Boolean ?: false
        override fun getInt(key: String, defaultValue: Int) = values[key] as? Int ?: defaultValue
    }

    @Test fun pathsAndKeysStayWireCompatible() {
        assertEquals("/player/state", WearDataContract.PLAYER_STATE_PATH)
        assertEquals("/wish/active", WearDataContract.WISH_STATE_PATH)
        assertEquals("/player/toggle", WearDataContract.PLAYBACK_TOGGLE_PATH)
    }

    @Test fun playerStateKeepsExactWireValues() {
        val map = FakeDataMap()
        WearDataContract.writePlayerState(map, WearDataContract.PlayerState(PlayerDisplayStatus.IN_VORBEREITUNG, true,
            TrackMetadata("Prüftitel", "Prüfinterpret"), BroadcastHeading(BroadcastHeadingKind.MODERATOR, "Prüf-DJ")), 1_234L)
        assertEquals(linkedMapOf<String, Any>("status" to "IN_VORBEREITUNG", "wantsPlayback" to true, "title" to "Prüftitel",
            "artist" to "Prüfinterpret", "headingKind" to "MODERATOR", "headingValue" to "Prüf-DJ", "updatedAt" to 1_234L), map.values)
    }

    @Test fun missingTrackAndHeadingValueAreEncodedAsEmptyStrings() {
        val map = FakeDataMap()
        WearDataContract.writePlayerState(map, WearDataContract.PlayerState(PlayerDisplayStatus.GESTOPPT, false, null,
            BroadcastHeading(BroadcastHeadingKind.DEFAULT)), 5L)
        assertEquals("", map.values["title"])
        assertEquals("", map.values["artist"])
        assertEquals("", map.values["headingValue"])
        val read = WearDataContract.readPlayerState(map)
        assertNull(read.track)
        assertEquals(BroadcastHeading(BroadcastHeadingKind.DEFAULT, ""), read.broadcastHeading)
    }

    @Test fun everyPlayerStatusAndHeadingRoundTrips() {
        PlayerDisplayStatus.entries.forEach { status ->
            BroadcastHeadingKind.entries.forEach { kind ->
                val map = FakeDataMap()
                val track = TrackMetadata("Titel", "Interpret")
                WearDataContract.writePlayerState(map, WearDataContract.PlayerState(status, status == PlayerDisplayStatus.LIVE, track,
                    BroadcastHeading(kind, "Wert")), 1L)
                assertEquals(status.name, map.values["status"])
                assertEquals(kind.name, map.values["headingKind"])
                assertEquals(PlayerUiModel(status, status == PlayerDisplayStatus.LIVE, BroadcastHeading(kind, "Wert"), track = track),
                    WearDataContract.readPlayerState(map))
            }
        }
    }

    @Test fun unknownCodesFallBackSafely() {
        val map = FakeDataMap().apply { putString("status", "NEU"); putString("headingKind", "NEU"); putString("wishState", "NEU") }
        val read = WearDataContract.readPlayerState(map)
        assertEquals(PlayerDisplayStatus.STATUS_UNBEKANNT, read.displayStatus)
        assertEquals(BroadcastHeadingKind.DEFAULT, read.broadcastHeading.kind)
        assertEquals(false, read.wantsPlayback)
        assertNull(WearDataContract.readWishState(map))
        assertNull(WearDataContract.readWishState(FakeDataMap()))
    }

    @Test fun wishStateRoundTripsWithoutDeliveryDeadline() {
        WishState.entries.forEach { state ->
            val map = FakeDataMap()
            WearDataContract.writeWishState(map, "wunsch-1", WishStatus(state, 3, deliveryDeadlineEpochMillis = 99L), 7L)
            assertEquals(linkedMapOf<String, Any>("submissionId" to "wunsch-1", "wishState" to state.name, "wishPosition" to 3,
                "updatedAt" to 7L), map.values)
            assertEquals(WishStatus(state, 3), WearDataContract.readWishState(map))
        }
        val withoutPosition = FakeDataMap()
        WearDataContract.writeWishState(withoutPosition, "wunsch-2", WishStatus(WishState.RECEIVED), 8L)
        assertEquals(-1, withoutPosition.values["wishPosition"])
        assertEquals(WishStatus(WishState.RECEIVED), WearDataContract.readWishState(withoutPosition))
    }
}
