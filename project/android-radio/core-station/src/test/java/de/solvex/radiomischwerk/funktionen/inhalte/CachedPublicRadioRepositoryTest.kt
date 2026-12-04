package de.solvex.radiomischwerk.funktionen.inhalte

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.PublicRadioDataSource
import de.solvex.radiomischwerk.model.PublicSchedule
import de.solvex.radiomischwerk.model.PublicTeam
import de.solvex.radiomischwerk.model.PublicTeamMember
import java.time.Instant
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.*
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CachedPublicRadioRepositoryTest {
    private val timestamp = Instant.parse("2026-11-10T12:00:00Z").toEpochMilli()
    private val monday = "2026-11-09"
    private val team = PublicTeam(true, 1, listOf(PublicTeamMember("Beispielmoderation")), profileRevision = 0)

    private inner class Source : PublicRadioDataSource {
        var teamCalls = 0
        val scheduleCalls = mutableListOf<String>()
        var gate: CompletableDeferred<Unit>? = null
        var fail = false
        var nextTeam = team
        var scheduleRevision = 1
        override suspend fun getTeam(): PublicTeam {
            teamCalls++; gate?.await(); check(!fail); return nextTeam
        }
        override suspend fun getSchedule(monday: String): PublicSchedule {
            scheduleCalls += monday; gate?.await(); check(!fail)
            return PublicSchedule(monday, true, scheduleRevision, emptyList())
        }
    }

    private class Store : PublicRadioCache {
        var snapshot = PublicRadioCacheSnapshot()
        var readFails = false
        var writeFails = false
        override suspend fun load(): PublicRadioCacheSnapshot { check(!readFails); return snapshot }
        override suspend fun save(snapshot: PublicRadioCacheSnapshot) { check(!writeFails); this.snapshot = snapshot }
    }

    @Test fun editorRefreshBypassesFreshCacheAndRejectsOlderRevisions() = runTest {
        val source = Source()
        val repo = CachedPublicRadioRepository(source, Store(), backgroundScope) { timestamp }
        assertEquals(1, repo.getSchedule(monday).revision)
        source.scheduleRevision = 3
        assertEquals(1, repo.getSchedule(monday).revision)
        assertEquals(3, repo.refreshSchedule(monday).revision)
        source.scheduleRevision = 2
        assertEquals(3, repo.refreshSchedule(monday).revision)
        assertEquals(3, repo.schedule(monday).value.data?.revision)
        assertEquals(3, source.scheduleCalls.size)
    }

    @Test fun startPreloadsTeamAndAllThreeWeeksAndJoiningTabDoesNotDuplicateRequests() = runTest {
        val source = Source().apply { gate = CompletableDeferred() }
        val cache = Store()
        val repo = CachedPublicRadioRepository(source, cache, backgroundScope) { timestamp }
        repo.preload()
        repo.setForeground(true)
        runCurrent()
        assertEquals(1, source.teamCalls)
        assertEquals(setOf("2026-11-02", monday, "2026-11-16"), source.scheduleCalls.toSet())
        val joined = async { repo.getTeam() }
        runCurrent()
        assertEquals(1, source.teamCalls)
        source.gate!!.complete(Unit)
        runCurrent()
        assertEquals(team, joined.await())
        repeat(3) { assertEquals(team, repo.getTeam()); repo.getSchedule(monday) }
        assertEquals(1, source.teamCalls)
        assertEquals(3, source.scheduleCalls.size)
        assertEquals(team, repo.team.value.data)
        assertEquals(3, cache.snapshot.weeks.size)
        repo.setForeground(false)
        advanceTimeBy(120_000)
        runCurrent()
        assertEquals(1, source.teamCalls)
    }

    @Test fun restartShowsSavedDataDuringRefreshAndKeepsItAfterNetworkFailure() = runTest {
        val store = Store()
        val first = CachedPublicRadioRepository(Source(), store, backgroundScope) { timestamp }
        first.getTeam(); first.getSchedule(monday)
        var now = timestamp + 120_000
        val next = Source().apply { gate = CompletableDeferred(); fail = true }
        val restarted = CachedPublicRadioRepository(next, store, backgroundScope) { now }
        restarted.setForeground(true)
        runCurrent()
        assertEquals(team, restarted.team.value.data)
        assertTrue(restarted.team.value.fromCache)
        assertTrue(restarted.team.value.isLoading)
        assertEquals(monday, restarted.schedule(monday).value.data!!.week)
        next.gate!!.complete(Unit)
        runCurrent()
        assertEquals(team, restarted.team.value.data)
        assertTrue(restarted.team.value.refreshFailed)
        assertEquals(team, restarted.getTeam())
        assertEquals(1, next.teamCalls)
        now += 31_000
        next.fail = false
        next.nextTeam = team.copy(revision = 2, profiles = listOf(PublicTeamMember("Neuer öffentlicher Stand")))
        assertEquals(2, restarted.getTeam().revision)
        assertFalse(restarted.team.value.fromCache)
        assertFalse(restarted.team.value.refreshFailed)
        assertEquals(2, next.teamCalls)
        restarted.setForeground(false)
    }

    @Test fun confirmedEmptyOrUnpublishedResponseReplacesOldData() = runTest {
        val source = Source()
        var now = timestamp
        val repo = CachedPublicRadioRepository(source, Store(), backgroundScope) { now }
        repo.getTeam()
        source.nextTeam = PublicTeam(false, 2, emptyList())
        now += 60_001
        assertFalse(repo.getTeam().ready)
        assertTrue(repo.team.value.data!!.profiles.isEmpty())
        assertFalse(repo.team.value.refreshFailed)
    }

    @Test fun corruptCacheAndFailedCacheWriteDoNotPreventConfirmedNetworkData() = runTest {
        val cache = Store().apply { readFails = true; writeFails = true }
        val source = Source()
        val repo = CachedPublicRadioRepository(source, cache, backgroundScope) { timestamp }
        assertEquals(team, repo.getTeam())
        assertEquals(team, repo.team.value.data)
        assertFalse(repo.team.value.refreshFailed)
        assertEquals(team, repo.getTeam())
        assertEquals(1, source.teamCalls)
    }

    @Test fun firstFailureHasNoInventedDataAndQuickRetryDoesNotFloodTheServer() = runTest {
        val source = Source().apply { fail = true }
        val repo = CachedPublicRadioRepository(source, Store(), backgroundScope) { timestamp }
        assertTrue(runCatching { repo.getTeam() }.isFailure)
        assertNull(repo.team.value.data)
        assertTrue(repo.team.value.refreshFailed)
        assertTrue(runCatching { repo.getTeam() }.isFailure)
        assertEquals(1, source.teamCalls)
    }

    @Test fun cacheCodecRoundTripPreservesPublicProjectionAndRejectsInvalidData() = runTest {
        val store = Store()
        val repo = CachedPublicRadioRepository(Source(), store, backgroundScope) { timestamp }
        repo.getTeam(); repo.getSchedule(monday)
        val text = PublicRadioCacheCodec.encode(store.snapshot)
        val decoded = PublicRadioCacheCodec.decode(text)
        assertEquals(team, decoded.team!!.data)
        assertEquals(monday, decoded.weeks.getValue(monday).data!!.week)
        assertTrue(decoded.team.fromCache)
        assertTrue(runCatching { PublicRadioCacheCodec.decode(text.replace(monday, "2026-11-10")) }.isFailure)
        assertTrue(runCatching { PublicRadioCacheCodec.decode(text.replace("Beispielmoderation", "x".repeat(51))) }.isFailure)
        assertTrue(runCatching { PublicRadioCacheCodec.decode(text.replace("\"Beispielmoderation\"", "123")) }.isFailure)
        assertTrue(runCatching { PublicRadioCacheCodec.decode("x".repeat(1_048_577)) }.isFailure)
        assertTrue(runCatching { PublicRadioCacheCodec.decode("{broken") }.isFailure)
    }
}
