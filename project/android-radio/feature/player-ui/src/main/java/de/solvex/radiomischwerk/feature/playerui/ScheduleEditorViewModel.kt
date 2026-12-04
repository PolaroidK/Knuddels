package de.solvex.radiomischwerk.feature.playerui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

data class ScheduleDraft(val week: String, val revision: Int, val original: PublicScheduleEntry, val entry: PublicScheduleEntry) {
    val dirty get() = original != entry
}
data class ScheduleEditorUi(
    val unlocked: Boolean = false, val editing: Boolean = false, val loginOpen: Boolean = false,
    val busy: Boolean = false, val problem: EditorProblem? = null, val draft: ScheduleDraft? = null,
    val moderators: List<String> = emptyList(), val discardPrompt: Boolean = false, val deletePrompt: Boolean = false,
    val pending: Boolean = false, val saved: Boolean = false, val conflictPlan: PublicSchedule? = null,
)

class ScheduleEditorViewModel(private val repository: ScheduleEditorRepository?, private val public: PublicRadioRepository?) : ViewModel() {
    private val mutableUi = MutableStateFlow(ScheduleEditorUi())
    val ui = mutableUi.asStateFlow()
    val session = repository?.session ?: MutableStateFlow(EditorSession())
    private val sequence = EditorUnlockSequence()
    private var afterDiscard: (() -> Unit)? = null
    fun tapBrand(brand: Boolean) { if (sequence.tap(brand)) mutableUi.update { it.copy(unlocked = true) } }
    fun background() { sequence.reset() }
    fun clearProblem() { mutableUi.update { it.copy(problem = null) } }
    fun openLogin() { mutableUi.update { it.copy(loginOpen = true, problem = if (repository == null) EditorProblem.UNCONFIGURED else null) } }
    fun closeLogin() { if (!ui.value.busy) mutableUi.update { it.copy(loginOpen = false, problem = null) } }
    fun refreshAccess() {
        if (ui.value.busy || repository == null) return
        runOperation {
            repository.checkAccess()
            mutableUi.update { it.copy(pending = repository.hasPendingChange()) }
        }
    }
    fun signIn(email: String, password: String) = runOperation {
        val repo = repository ?: throw ScheduleEditorException(EditorProblem.UNCONFIGURED)
        repo.signIn(email, password)
        mutableUi.update { it.copy(loginOpen = false, unlocked = true, pending = repo.hasPendingChange()) }
    }
    fun startEditing(onOpen: () -> Unit) = leave {
        if (session.value.allowed) { mutableUi.update { it.copy(editing = true, problem = null, saved = false) }; onOpen() }
        else openLogin()
    }
    fun stopEditing() = leave { mutableUi.update { it.copy(editing = false, draft = null, problem = null) } }
    fun signOut() = leave {
        repository?.signOut(); sequence.reset(); mutableUi.value = ScheduleEditorUi()
    }
    fun leave(action: () -> Unit) {
        if (ui.value.busy) return
        if (ui.value.draft?.dirty == true && !ui.value.pending) {
            afterDiscard = action; mutableUi.update { it.copy(discardPrompt = true) }
        } else { mutableUi.update { it.copy(draft = null) }; action() }
    }
    fun keepDraft() { afterDiscard = null; mutableUi.update { it.copy(discardPrompt = false) } }
    fun discardDraft() {
        val action = afterDiscard; afterDiscard = null
        mutableUi.update { it.copy(discardPrompt = false, draft = null, conflictPlan = null, problem = null) }; action?.invoke()
    }
    fun back(action: () -> Unit) {
        when {
            ui.value.draft != null -> leave { }
            ui.value.editing -> stopEditing()
            else -> leave(action)
        }
    }
    fun openDraft(plan: PublicSchedule, selected: PublicScheduleEntry?, day: String) = runOperation {
        val repo = checkNotNull(repository)
        repo.checkAccess()
        if (!session.value.allowed) throw ScheduleEditorException(EditorProblem.NOT_AUTHORIZED)
        if (repo.hasPendingChange()) throw ScheduleEditorException(EditorProblem.UNCERTAIN)
        val fresh = repo.loadWeek(plan.week)
        val entry = if (selected == null) PublicScheduleEntry("", day, "12:00", "14:00", "live", "fixed", "", "")
            else fresh.entries.find { it.id == selected.id } ?: throw ScheduleEditorException(EditorProblem.NOT_FOUND)
        if (entry.isGeneratedScheduleGap()) throw ScheduleEditorException(EditorProblem.INVALID)
        val moderators = repo.moderators()
        mutableUi.update { it.copy(draft = ScheduleDraft(fresh.week, checkNotNull(fresh.revision), entry, entry),
            moderators = (moderators + entry.moderator).filter(String::isNotBlank).distinct(), saved = false, conflictPlan = null) }
    }
    fun change(entry: PublicScheduleEntry) {
        if (!ui.value.busy && !ui.value.pending) mutableUi.update { it.copy(draft = it.draft?.copy(entry = entry), problem = null, saved = false) }
    }
    fun requestDelete() { mutableUi.update { it.copy(deletePrompt = true) } }
    fun cancelDelete() { mutableUi.update { it.copy(deletePrompt = false) } }
    fun save(delete: Boolean = false) = runOperation {
        val draft = ui.value.draft ?: return@runOperation
        if (!delete && !validScheduleDraft(draft.entry, today().with(DayOfWeek.MONDAY))) throw ScheduleEditorException(EditorProblem.INVALID)
        mutableUi.update { it.copy(deletePrompt = false) }
        val targetWeek = scheduleMonday(draft.entry.date)
        if (!delete && draft.entry.id.isBlank() && targetWeek != draft.week) {
            // Neue Sendungen werden unmittelbar in ihrer ausgewählten Zielwoche angelegt.
            val target = checkNotNull(repository).loadWeek(targetWeek)
            saved(repository.submit(ScheduleChange(id(), "save", targetWeek, checkNotNull(target.revision), entry = draft.entry)))
        } else saved(checkNotNull(repository).submit(ScheduleChange(id(), if (delete) "delete" else "save", draft.week,
            draft.revision, draft.entry.id.takeIf(String::isNotBlank), if (delete) null else draft.entry)))
    }
    fun recover() = runOperation { checkNotNull(repository).recover()?.let { saved(it) }; mutableUi.update { it.copy(pending = false) } }
    fun loadConflict() = runOperation {
        val draft = ui.value.draft ?: return@runOperation
        mutableUi.update { it.copy(conflictPlan = checkNotNull(repository).loadWeek(draft.week), problem = EditorProblem.CONFLICT) }
    }
    fun applyConflict() {
        val state = ui.value; val draft = state.draft ?: return; val plan = state.conflictPlan ?: return
        if (draft.entry.id.isNotBlank() && plan.entries.none { it.id == draft.entry.id }) {
            mutableUi.update { it.copy(problem = EditorProblem.NOT_FOUND, conflictPlan = null) }; return
        }
        mutableUi.update { it.copy(draft = draft.copy(revision = checkNotNull(plan.revision)), conflictPlan = null, problem = null) }
        save()
    }
    private suspend fun saved(result: ScheduleSaved) {
        mutableUi.update { it.copy(draft = null, saved = true, pending = false, conflictPlan = null) }
        try { public?.refreshSchedule(result.week); result.movedToWeek?.let { public?.refreshSchedule(it) } }
        catch (cancelled: CancellationException) { throw cancelled }
        catch (_: Exception) { /* Speicherung ist bestätigt; der öffentliche Cache zeigt seinen Nachladefehler. */ }
    }
    private fun runOperation(block: suspend () -> Unit) {
        if (ui.value.busy) return
        mutableUi.update { it.copy(busy = true, problem = null) }
        viewModelScope.launch {
            try { block() }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) {
                val problem = (error as? ScheduleEditorException)?.problem ?: EditorProblem.NETWORK
                mutableUi.update { it.copy(problem = problem, pending = repository?.hasPendingChange() == true,
                    editing = if (problem == EditorProblem.NOT_AUTHORIZED) false else it.editing,
                    draft = if (problem == EditorProblem.NOT_AUTHORIZED) null else it.draft) }
            } finally { mutableUi.update { it.copy(busy = false) } }
        }
    }
    private fun id() = UUID.randomUUID().toString().replace("-", "")
    private fun today() = LocalDate.now(ZoneId.of("Europe/Berlin"))
}
