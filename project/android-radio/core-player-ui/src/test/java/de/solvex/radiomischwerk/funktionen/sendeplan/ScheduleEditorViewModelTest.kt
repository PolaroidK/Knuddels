package de.solvex.radiomischwerk.funktionen.sendeplan

import de.solvex.radiomischwerk.feature.playerui.*
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.*
import org.junit.After
import org.junit.Before
import org.junit.Test
import org.junit.Assert.*
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId

@OptIn(ExperimentalCoroutinesApi::class)
class ScheduleEditorViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(DayOfWeek.MONDAY)
    private val entry get() = PublicScheduleEntry("mw_fixture", monday.toString(), "12:00", "14:00", "live", "fixed", "Beispiel", "Original")
    private inner class Repo : ScheduleEditorRepository {
        override val session = MutableStateFlow(EditorSession(true, true))
        var plan = PublicSchedule(monday.toString(), true, 3, listOf(entry))
        var fail: EditorProblem? = null
        var submitted: ScheduleChange? = null
        var pending = false
        var signedOut = false
        override suspend fun checkAccess() { }
        override suspend fun signIn(email: String, password: String) { session.value = EditorSession(true, true) }
        override fun signOut() { signedOut = true; session.value = EditorSession() }
        override suspend fun loadWeek(week: String) = plan
        override suspend fun moderators() = listOf("Beispiel")
        override fun hasPendingChange() = pending
        override suspend fun recover(): ScheduleSaved { pending = false; return ScheduleSaved(plan.week, 4) }
        override suspend fun submit(change: ScheduleChange): ScheduleSaved {
            submitted = change
            fail?.let { throw ScheduleEditorException(it) }
            return ScheduleSaved(change.week, change.expectedRevision + 1)
        }
    }
    @Before fun setUp() { Dispatchers.setMain(dispatcher) }
    @After fun tearDown() { Dispatchers.resetMain() }
    @Test fun endingEditModePreservesLoginAndConfirmsUnsavedChanges() = runTest(dispatcher) {
        val repo = Repo(); val vm = ScheduleEditorViewModel(repo, null)
        vm.startEditing {}; vm.openDraft(repo.plan, entry, entry.date); advanceUntilIdle()
        vm.change(entry.copy(topic = "Entwurf")); vm.stopEditing()
        assertTrue(vm.ui.value.discardPrompt); assertTrue(vm.ui.value.editing)
        vm.keepDraft(); assertEquals("Entwurf", vm.ui.value.draft?.entry?.topic)
        vm.stopEditing(); vm.discardDraft()
        assertFalse(vm.ui.value.editing); assertTrue(repo.session.value.allowed); assertFalse(repo.signedOut)
        vm.signOut(); assertFalse(vm.ui.value.unlocked); assertTrue(repo.signedOut)
    }
    @Test fun conflictKeepsDraftAndExplicitComparisonUsesTheNewRevision() = runTest(dispatcher) {
        val repo = Repo(); val vm = ScheduleEditorViewModel(repo, null)
        vm.startEditing {}; vm.openDraft(repo.plan, entry, entry.date); advanceUntilIdle()
        vm.change(entry.copy(topic = "Entwurf")); repo.fail = EditorProblem.CONFLICT
        vm.save(); advanceUntilIdle()
        assertEquals(EditorProblem.CONFLICT, vm.ui.value.problem)
        assertEquals("Entwurf", vm.ui.value.draft?.entry?.topic)
        repo.plan = repo.plan.copy(revision = 4); vm.loadConflict(); advanceUntilIdle()
        repo.fail = null; vm.applyConflict(); advanceUntilIdle()
        assertEquals(4, repo.submitted?.expectedRevision); assertTrue(vm.ui.value.saved)
    }
    @Test fun deletionDoesNotRequireAValidOldTopicAndGeneratedGapsCannotOpen() = runTest(dispatcher) {
        val repo = Repo(); repo.plan = repo.plan.copy(entries = listOf(entry.copy(topic = "")))
        val vm = ScheduleEditorViewModel(repo, null)
        vm.startEditing {}; vm.openDraft(repo.plan, entry, entry.date); advanceUntilIdle()
        vm.save(delete = true); advanceUntilIdle()
        assertEquals("delete", repo.submitted?.operation); assertTrue(vm.ui.value.saved)
        val gap = entry.copy(id = "autodj_fixture"); repo.plan = repo.plan.copy(entries = listOf(gap))
        vm.openDraft(repo.plan, gap, gap.date); advanceUntilIdle()
        assertEquals(EditorProblem.INVALID, vm.ui.value.problem); assertNull(vm.ui.value.draft)
    }
    @Test fun unconfirmedSubmissionBlocksNewEditsUntilRecovery() = runTest(dispatcher) {
        val repo = Repo(); repo.pending = true; val vm = ScheduleEditorViewModel(repo, null)
        vm.refreshAccess(); advanceUntilIdle(); assertTrue(vm.ui.value.pending)
        vm.recover(); advanceUntilIdle(); assertFalse(vm.ui.value.pending); assertTrue(vm.ui.value.saved)
    }
}
