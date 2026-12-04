package de.solvex.radiomischwerk.funktionen.charts

import de.solvex.radiomischwerk.data.station.*
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.*
import org.junit.Assert.*
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SongRatingsRepositoryTest {
    private val first = "a".repeat(64)
    private val second = "b".repeat(64)
    private val initial = RecentSongRatings("2026-11", 1_794_312_000_000,
        listOf(RatedSong(first, "Song eins", "Band eins", 1_794_310_000, 0), RatedSong(second, "Song zwei", "Band zwei", 1_794_309_000, 2)))
    private inner class Api : SongRatingsApi {
        var visible = true
        var settingsFail = false
        var recentFail = false
        var submitFail = false
        var mismatchReceipt = false
        var settingsCalls = 0
        var recentCalls = 0
        var settingsGate: CompletableDeferred<Unit>? = null
        var recentGate: CompletableDeferred<Unit>? = null
        var submitGate: CompletableDeferred<Unit>? = null
        var next = initial
        val commands = mutableListOf<SongRatingCommand>()
        override suspend fun getVisibility(): Boolean { settingsCalls++; settingsGate?.await(); check(!settingsFail); return visible }
        override suspend fun getRecent(): RecentSongRatings { recentCalls++; val captured = next; recentGate?.await(); check(!recentFail); return captured }
        override suspend fun submit(command: SongRatingCommand): SongRatingReceipt {
            commands += command; submitGate?.await(); check(!submitFail)
            return SongRatingReceipt(command.month, command.songId, if (mismatchReceipt) 1 else command.stars)
        }
    }

    @Test fun preloadsOncePollsVisibilityAndStopsBothTimersInTheBackground() = runTest {
        val api = Api()
        val repo = DefaultSongRatingsRepository(api, backgroundScope) { "command" }
        repo.setForeground(true); runCurrent()
        assertEquals(ChartsVisibility.VISIBLE, repo.state.value.visibility)
        assertEquals(initial, repo.state.value.recent)
        assertEquals(1, api.recentCalls)
        api.visible = false
        advanceTimeBy(5_000); runCurrent()
        assertEquals(ChartsVisibility.HIDDEN, repo.state.value.visibility)
        repo.rate(first, 5); runCurrent(); assertTrue(api.commands.isEmpty())
        api.settingsFail = true
        advanceTimeBy(5_000); runCurrent()
        assertEquals(ChartsVisibility.UNKNOWN, repo.state.value.visibility)
        repo.setForeground(false)
        val count = api.settingsCalls
        advanceTimeBy(30_000); runCurrent()
        assertEquals(count, api.settingsCalls)
    }

    @Test fun slowSettingsAndRecentCallsAreSharedInsteadOfOverlapping() = runTest {
        val api = Api().apply { settingsGate = CompletableDeferred(); recentGate = CompletableDeferred() }
        val repo = DefaultSongRatingsRepository(api, backgroundScope) { "command" }
        repo.setForeground(true); repeat(3) { repo.refresh() }; runCurrent()
        assertEquals(1, api.settingsCalls)
        api.settingsGate!!.complete(Unit); runCurrent()
        assertEquals(1, api.recentCalls)
        repeat(3) { repo.refresh() }; runCurrent()
        assertEquals(1, api.recentCalls)
        api.recentGate!!.complete(Unit); runCurrent()
        assertFalse(repo.state.value.loading)
    }

    @Test fun unknownSaveKeepsTheOldStarsAndRetryReusesTheExactCommand() = runTest {
        val api = Api().apply { submitFail = true }
        var ids = 0
        val repo = DefaultSongRatingsRepository(api, backgroundScope) { "command-${++ids}" }
        repo.refresh(); runCurrent()
        repo.rate(first, 4); runCurrent()
        assertEquals(0, repo.state.value.recent!!.songs.first().stars)
        assertTrue(repo.state.value.actions.getValue(first).failed)
        api.submitFail = false
        repo.retry(first); runCurrent()
        assertEquals(api.commands[0], api.commands[1])
        assertEquals(1, ids)
        assertEquals(4, repo.state.value.recent!!.songs.first().stars)
        assertEquals(2, repo.state.value.recent!!.songs.last().stars)
        assertTrue(repo.state.value.actions.isEmpty())
        repo.rate(first, 5); runCurrent()
        assertEquals(2, ids)
    }

    @Test fun removingAVoteKeepsTheOldStarsUntilConfirmationAndRejectsAStaleListAfterRetry() = runTest {
        val api = Api().apply { submitFail = true }
        var ids = 0
        val repo = DefaultSongRatingsRepository(api, backgroundScope) { "command-${++ids}" }
        repo.refresh(); runCurrent()
        repo.rate(second, 0); runCurrent()
        assertEquals(2, repo.state.value.recent!!.songs.last().stars)
        assertTrue(repo.state.value.actions.getValue(second).failed)
        assertEquals(0, api.commands.single().stars)
        api.submitFail = false
        api.submitGate = CompletableDeferred()
        repo.retry(second); runCurrent()
        assertEquals(api.commands[0], api.commands[1])
        assertEquals(1, ids)
        assertEquals(2, repo.state.value.recent!!.songs.last().stars)
        api.recentGate = CompletableDeferred()
        repo.refresh(); runCurrent()
        api.submitGate!!.complete(Unit); runCurrent()
        assertEquals(0, repo.state.value.recent!!.songs.last().stars)
        api.recentGate!!.complete(Unit); runCurrent()
        assertEquals(0, repo.state.value.recent!!.songs.last().stars)
        repo.rate(second, 5); runCurrent()
        assertEquals(2, ids)
        assertEquals(5, repo.state.value.recent!!.songs.last().stars)
    }

    @Test fun independentSongsMaySaveTogetherButDoubleTapsDoNotDuplicateARequest() = runTest {
        val api = Api().apply { submitGate = CompletableDeferred() }
        var ids = 0
        val repo = DefaultSongRatingsRepository(api, backgroundScope) { "command-${++ids}" }
        repo.refresh(); runCurrent()
        repo.rate(first, 4); repo.rate(first, 5); repo.rate(second, 3); runCurrent()
        assertEquals(2, api.commands.size)
        assertTrue(repo.state.value.actions.values.all { it.saving })
        assertEquals(0, repo.state.value.recent!!.songs.first().stars)
        api.submitGate!!.complete(Unit); runCurrent()
        assertEquals(listOf(4, 3), repo.state.value.recent!!.songs.map { it.stars })
    }

    @Test fun aSlowListCannotUndoANewerConfirmedVoteButStillUpdatesOtherSongs() = runTest {
        val api = Api()
        val repo = DefaultSongRatingsRepository(api, backgroundScope) { "command" }
        repo.refresh(); runCurrent()
        api.next = initial.copy(songs = initial.songs.map { if (it.id == second) it.copy(stars = 5) else it })
        api.recentGate = CompletableDeferred()
        repo.refresh(); runCurrent()
        repo.rate(first, 4); runCurrent()
        api.recentGate!!.complete(Unit); runCurrent()
        assertEquals(listOf(4, 5), repo.state.value.recent!!.songs.map { it.stars })
    }

    @Test fun newMonthClearsUnknownOldCommandsAndAnOldReceiptDoesNotResurrectThem() = runTest {
        val api = Api().apply { submitGate = CompletableDeferred() }
        val repo = DefaultSongRatingsRepository(api, backgroundScope) { "command" }
        repo.refresh(); runCurrent(); repo.rate(first, 4); runCurrent()
        api.next = initial.copy(month = "2026-12", songs = initial.songs.map { it.copy(stars = 0) })
        repo.refresh(); runCurrent()
        assertTrue(repo.state.value.actions.isEmpty())
        api.submitGate!!.complete(Unit); runCurrent()
        assertEquals("2026-12", repo.state.value.recent!!.month)
        assertEquals(0, repo.state.value.recent!!.songs.first().stars)
        repo.retry(first); runCurrent(); assertEquals(1, api.commands.size)
    }

    @Test fun malformedReceiptAndFailedRefreshNeverClaimASavedVote() = runTest {
        val api = Api().apply { mismatchReceipt = true }
        val repo = DefaultSongRatingsRepository(api, backgroundScope) { "command" }
        repo.refresh(); runCurrent(); repo.rate(first, 4); runCurrent()
        assertTrue(repo.state.value.actions.getValue(first).failed)
        assertEquals(0, repo.state.value.recent!!.songs.first().stars)
        api.recentFail = true; repo.refresh(); runCurrent()
        assertEquals(initial, repo.state.value.recent)
        assertTrue(repo.state.value.loadFailed)
        repo.rate(second, 3); runCurrent(); assertEquals(1, api.commands.size)
    }

    @Test fun sharedAnonymousSessionAvoidsParallelSignInsAndCanRetryAfterFailure() = runTest {
        var hasUser = false
        var calls = 0
        val gate = CompletableDeferred<Unit>()
        val session = FirebaseRadioSession({ hasUser }) { calls++; gate.await(); hasUser = true }
        val firstCall = async { session.ensureAuthenticated() }
        val secondCall = async { session.ensureAuthenticated() }
        runCurrent(); assertEquals(1, calls)
        gate.complete(Unit); firstCall.await(); secondCall.await()
        session.ensureAuthenticated(); assertEquals(1, calls)
        var failed = true
        val retrySession = FirebaseRadioSession({ hasUser && !failed }) { check(!failed); hasUser = true }
        assertTrue(runCatching { retrySession.ensureAuthenticated() }.isFailure)
        failed = false; retrySession.ensureAuthenticated()
    }
}
