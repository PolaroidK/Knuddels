package de.solvex.radiomischwerk.model

import kotlinx.coroutines.flow.StateFlow
import java.time.DayOfWeek
import java.time.LocalDate

enum class EditorProblem { NOT_AUTHORIZED, LOGIN, NETWORK, CONFLICT, INVALID, UNCERTAIN, NOT_FOUND, UNCONFIGURED }
class ScheduleEditorException(val problem: EditorProblem) : Exception(problem.name)
data class EditorSession(val signedIn: Boolean = false, val allowed: Boolean = false, val checking: Boolean = false)

data class ScheduleChange(
    val commandId: String, val operation: String, val week: String, val expectedRevision: Int,
    val id: String? = null, val entry: PublicScheduleEntry? = null,
)
data class ScheduleSaved(val week: String, val revision: Int, val movedToWeek: String? = null)

interface ScheduleEditorRepository {
    val session: StateFlow<EditorSession>
    suspend fun checkAccess()
    suspend fun signIn(email: String, password: String)
    fun signOut()
    suspend fun loadWeek(week: String): PublicSchedule
    suspend fun moderators(): List<String>
    suspend fun submit(change: ScheduleChange): ScheduleSaved
    suspend fun recover(): ScheduleSaved?
    fun hasPendingChange(): Boolean
}
interface ScheduleEditorDependencies { val scheduleEditorRepository: ScheduleEditorRepository? }

/** Versteckter Einstieg; die eigentliche Berechtigung wird ausschließlich im Backend geprüft. */
class EditorUnlockSequence {
    private var step = 0
    fun reset() { step = 0 }
    fun tap(brand: Boolean): Boolean {
        step = if (brand) { if (step < 5) step + 1 else 1 }
            else if (step in 5..9) step + 1 else 0
        return (step == 10).also { if (it) reset() }
    }
}

fun PublicScheduleEntry.isGeneratedScheduleGap() = id.startsWith("autodj_")
fun scheduleMonday(date: String): String = LocalDate.parse(date).with(DayOfWeek.MONDAY).toString()

/** Dieselben Eingabegrenzen wie cleanScheduleCommand; keine Umdeutung vorhandener Zeitarten. */
fun validScheduleDraft(entry: PublicScheduleEntry, monday: LocalDate): Boolean = runCatching {
    val day = LocalDate.parse(entry.date)
    val hour = Regex("(?:[01]\\d|2[0-3]):00")
    day >= monday.minusWeeks(1) && day <= monday.plusWeeks(1).plusDays(6) &&
        entry.topic?.trim()?.let { it.isNotEmpty() && it.length <= 80 && it.none(Char::isISOControl) } == true &&
        entry.moderator.trim().let { (entry.kind != "live" || it.isNotEmpty()) && it.length <= 50 && it.none(Char::isISOControl) } &&
        entry.kind in setOf("live", "autodj") && entry.timing in setOf("fixed", "allDay", "openEnd") &&
        hour.matches(entry.start) && (entry.timing != "fixed" || hour.matches(entry.end) && entry.start != entry.end)
}.getOrDefault(false)
