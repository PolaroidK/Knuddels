package de.solvex.radiomischwerk.funktionen.uhr

import de.solvex.radiomischwerk.feature.playback.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WearPlaybackToggleTest {
    private class FakeConnection(val failToggle: Boolean = false) : ToggleConnection {
        var toggles = 0
        var releases = 0
        override fun togglePlayback() { toggles++; if (failToggle) throw IllegalStateException("getrennt") }
        override fun release() { releases++ }
    }

    @Test fun togglesOnceAndReleasesAfterDelay() {
        val connection = FakeConnection()
        val scheduled = mutableListOf<Pair<Long, () -> Unit>>()
        assertTrue(WearPlaybackToggle({ connection }, { delay, action -> scheduled += delay to action }).run())
        assertEquals(1, connection.toggles)
        assertEquals(0, connection.releases)
        assertEquals(listOf(WearPlaybackToggle.RELEASE_DELAY_MILLIS), scheduled.map { it.first })
        scheduled.single().second()
        assertEquals(1, connection.releases)
    }

    @Test fun failedCommandReleasesImmediately() {
        val connection = FakeConnection(failToggle = true)
        var scheduled = 0
        assertFalse(WearPlaybackToggle({ connection }, { _, _ -> scheduled++ }).run())
        assertEquals(1, connection.releases)
        assertEquals(0, scheduled)
    }

    @Test fun failedConnectionIsContained() {
        assertFalse(WearPlaybackToggle({ throw SecurityException("nicht gebunden") }, { _, _ -> }).run())
    }

    @Test fun eachCommandUsesItsOwnConnection() {
        val connections = mutableListOf<FakeConnection>()
        val release = mutableListOf<() -> Unit>()
        repeat(2) { WearPlaybackToggle({ FakeConnection().also(connections::add) }, { _, action -> release += action }).run() }
        release.forEach { it() }
        assertEquals(listOf(1, 1), connections.map { it.releases })
    }
}
