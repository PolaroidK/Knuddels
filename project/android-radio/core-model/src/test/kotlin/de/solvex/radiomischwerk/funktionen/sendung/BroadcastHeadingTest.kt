package de.solvex.radiomischwerk.funktionen.sendung

import de.solvex.radiomischwerk.model.*
import org.junit.Assert.assertEquals
import org.junit.Test

class BroadcastHeadingTest {
    @Test
    fun autoDjAndLiveModeProduceTypedHeadings() {
        assertEquals(
            BroadcastHeading(BroadcastHeadingKind.AUTODJ),
            broadcastHeading(null, BroadcastMode.AUTODJ, null),
        )
        assertEquals(
            BroadcastHeading(BroadcastHeadingKind.LIVE),
            broadcastHeading(null, BroadcastMode.LIVE, null),
        )
        assertEquals(
            BroadcastHeading(BroadcastHeadingKind.MODERATOR, "Alex"),
            broadcastHeading(null, BroadcastMode.LIVE, " Alex "),
        )
    }

    @Test
    fun unknownModeUsesAnOptionalTopicOrNeutralDefault() {
        assertEquals(
            BroadcastHeading(BroadcastHeadingKind.TOPIC, "Dein Thema"),
            broadcastHeading(" Dein Thema ", BroadcastMode.UNKNOWN, null),
        )
        assertEquals(
            BroadcastHeading(BroadcastHeadingKind.DEFAULT),
            broadcastHeading(null, BroadcastMode.UNKNOWN, null),
        )
    }
}
