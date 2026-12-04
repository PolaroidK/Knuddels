package de.solvex.radiomischwerk.funktionen.weihnachten

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.SeasonalAppearance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SeasonalAppearanceRepositoryTest {
    private class FakeCache(var value: String? = null) : AppearanceCache {
        var writes = 0
        override fun read() = value
        override fun write(value: String) { this.value = value; writes++ }
    }

    private class FakeDocument : AppearanceDocument {
        var listener: ((AppearanceSnapshot?, Boolean) -> Unit)? = null
        var registrations = 0
        override fun listen(onEvent: (AppearanceSnapshot?, Boolean) -> Unit): () -> Unit {
            registrations++
            listener = onEvent
            return { if (listener === onEvent) listener = null }
        }
        fun server(value: Any?) = listener!!(AppearanceSnapshot(value, fromCache = false, hasPendingWrites = false), false)
        fun fail() = listener!!(null, true)
    }

    private class FakeScheduler : RetryScheduler {
        val pending = mutableListOf<Pair<Long, () -> Unit>>()
        override fun schedule(delayMillis: Long, action: () -> Unit) { pending += delayMillis to action }
        override fun cancelAll() = pending.clear()
        fun runNext() = pending.removeAt(0).second()
    }

    private val cache = FakeCache()
    private val document = FakeDocument()
    private val scheduler = FakeScheduler()
    private var key = "projekt"
    private val repository = FirebaseSeasonalAppearanceRepository({ AppearanceConnection(key, document, cache) }, scheduler)

    @Test fun startsFromConfirmedCacheWithoutListening() {
        cache.value = "christmas"
        assertEquals(SeasonalAppearance.CHRISTMAS, repository.appearance.value)
        assertEquals(0, document.registrations)
    }

    @Test fun unknownCacheMeansStandardAndChangedTargetRereadsCache() {
        cache.value = "sommer"
        assertEquals(SeasonalAppearance.STANDARD, repository.appearance.value)
        cache.value = "christmas"
        key = "anderes-projekt"
        repository.setForeground(true)
        assertEquals(SeasonalAppearance.CHRISTMAS, repository.appearance.value)
    }

    @Test fun acceptsOnlyConfirmedServerSnapshotsAndCachesChanges() {
        repository.setForeground(true)
        document.listener!!(AppearanceSnapshot("christmas", fromCache = true, hasPendingWrites = false), false)
        document.listener!!(AppearanceSnapshot("christmas", fromCache = false, hasPendingWrites = true), false)
        assertEquals(SeasonalAppearance.STANDARD, repository.appearance.value)
        assertNull(cache.value)
        document.server("christmas")
        assertEquals(SeasonalAppearance.CHRISTMAS, repository.appearance.value)
        assertEquals("christmas", cache.value)
        document.server("christmas")
        assertEquals(1, cache.writes)
        document.server(null)
        assertEquals(SeasonalAppearance.STANDARD, repository.appearance.value)
        assertEquals("standard", cache.value)
    }

    @Test fun listenerErrorsRetryWithCappedBackoffAndResetAfterSuccess() {
        repository.setForeground(true)
        val delays = mutableListOf<Long>()
        repeat(7) {
            document.fail()
            delays += scheduler.pending.single().first
            scheduler.runNext()
        }
        assertEquals(listOf(1_000L, 2_000L, 4_000L, 8_000L, 16_000L, 30_000L, 30_000L), delays)
        assertEquals(8, document.registrations)
        document.server("christmas")
        document.fail()
        assertEquals(1_000L, scheduler.pending.single().first)
    }

    @Test fun backgroundStopsListenerAndPendingRetry() {
        repository.setForeground(true)
        repository.setForeground(true)
        assertEquals(1, document.registrations)
        document.fail()
        repository.setForeground(false)
        assertEquals(0, scheduler.pending.size)
        repository.setForeground(true)
        document.server("christmas")
        repository.setForeground(false)
        assertNull(document.listener)
        assertEquals(SeasonalAppearance.CHRISTMAS, repository.appearance.value)
    }

    @Test fun lateEventsAfterStopAreIgnored() {
        repository.setForeground(true)
        val late = document.listener!!
        repository.setForeground(false)
        late(AppearanceSnapshot("christmas", fromCache = false, hasPendingWrites = false), false)
        assertEquals(SeasonalAppearance.STANDARD, repository.appearance.value)
    }

    @Test fun withoutFirebaseOnlyTheCacheApplies() {
        cache.value = "christmas"
        val offline = FirebaseSeasonalAppearanceRepository({ AppearanceConnection("ohne", null, cache) }, scheduler)
        offline.setForeground(true)
        assertEquals(SeasonalAppearance.CHRISTMAS, offline.appearance.value)
    }
}
