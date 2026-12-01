package de.solvex.radiomischwerk.data.station

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import de.solvex.radiomischwerk.model.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

/** Eigene Auth-Instanz im gleichen Projekt; verändert niemals die anonyme Besuchersitzung. */
class FirebaseScheduleEditorRepository(
    context: Context, app: FirebaseApp, region: String,
    authHost: String = "", authPort: Int = 9099, functionsHost: String = "", functionsPort: Int = 5001,
    configureEmulators: Boolean = true,
) : ScheduleEditorRepository {
    private val auth = FirebaseAuth.getInstance(app)
    private val functions = FirebaseFunctions.getInstance(app, region)
    private val journal = context.getSharedPreferences("schedule_editor_pending_${app.options.projectId}_${authHost.hashCode()}_$authPort", Context.MODE_PRIVATE)
    private val mutex = Mutex()
    private val mutableSession = MutableStateFlow(EditorSession(signedIn = auth.currentUser != null))
    override val session = mutableSession.asStateFlow()
    init {
        if (configureEmulators && authHost.isNotBlank()) auth.useEmulator(authHost, authPort)
        if (configureEmulators && functionsHost.isNotBlank()) functions.useEmulator(functionsHost, functionsPort)
    }

    private suspend fun call(name: String, data: Map<String, Any> = emptyMap()): Map<*, *> = try {
        withTimeout(15_000) { functions.getHttpsCallable(name).call(data).await().data as? Map<*, *>
            ?: throw ScheduleEditorException(EditorProblem.NETWORK) }
    } catch (error: Exception) {
        if (error is CancellationException && error !is kotlinx.coroutines.TimeoutCancellationException) throw error
        throw ScheduleEditorException(when ((error as? FirebaseFunctionsException)?.code) {
            FirebaseFunctionsException.Code.PERMISSION_DENIED, FirebaseFunctionsException.Code.UNAUTHENTICATED -> EditorProblem.NOT_AUTHORIZED
            FirebaseFunctionsException.Code.ABORTED -> EditorProblem.CONFLICT
            FirebaseFunctionsException.Code.NOT_FOUND -> EditorProblem.NOT_FOUND
            FirebaseFunctionsException.Code.INVALID_ARGUMENT, FirebaseFunctionsException.Code.FAILED_PRECONDITION,
            FirebaseFunctionsException.Code.RESOURCE_EXHAUSTED, FirebaseFunctionsException.Code.ALREADY_EXISTS -> EditorProblem.INVALID
            else -> EditorProblem.NETWORK
        })
    }
    private suspend fun access() {
        if (auth.currentUser == null) { mutableSession.value = EditorSession(); return }
        mutableSession.value = EditorSession(signedIn = true, checking = true)
        try {
            val result = call("getScheduleEditorAccess")
            if (result["allowed"] != true) {
                signOut()
                throw ScheduleEditorException(EditorProblem.NOT_AUTHORIZED)
            }
            mutableSession.value = EditorSession(signedIn = true, allowed = true)
        } catch (error: Exception) {
            mutableSession.value = EditorSession(signedIn = auth.currentUser != null)
            if ((error as? ScheduleEditorException)?.problem == EditorProblem.NOT_AUTHORIZED) signOut()
            throw error
        }
    }
    override suspend fun checkAccess() = mutex.withLock { access() }
    override suspend fun signIn(email: String, password: String) = mutex.withLock {
        try { withTimeout(15_000) { auth.signInWithEmailAndPassword(email.trim(), password).await() } }
        catch (error: Exception) {
            if (error is CancellationException && error !is kotlinx.coroutines.TimeoutCancellationException) throw error
            throw ScheduleEditorException(if (error is FirebaseAuthException) EditorProblem.LOGIN else EditorProblem.NETWORK)
        }
        access()
    }
    override fun signOut() { auth.signOut(); mutableSession.value = EditorSession() }
    override suspend fun loadWeek(week: String): PublicSchedule = PublicRadioResponseParser.schedule(call("getPublicSchedule", mapOf("week" to week)), week)
    override suspend fun moderators(): List<String> {
        val access = call("getScheduleEditorAccess", mapOf("moderatorOptions" to true))
        // Das Backend liefert moderatorOptions bei jeder Freigabe; ohne Freigabe gibt es keine Auswahl.
        return (access["moderatorOptions"] as? List<*>).orEmpty().filterIsInstance<String>().distinct()
    }
    private fun key() = auth.currentUser?.uid ?: throw ScheduleEditorException(EditorProblem.NOT_AUTHORIZED)
    override fun hasPendingChange() = auth.currentUser?.uid?.let { journal.contains(it) } == true
    private suspend fun clearReceipt(owner: String) = withContext(Dispatchers.IO) {
        check(journal.edit().remove(owner).commit())
    }

    private fun payload(change: ScheduleChange): Map<String, Any> = buildMap {
        put("commandId", change.commandId); put("operation", change.operation); put("week", change.week); put("expectedRevision", change.expectedRevision)
        change.id?.let { put("id", it) }
        change.entry?.let { put("entry", mapOf("date" to it.date, "kind" to it.kind, "timing" to it.timing,
            "start" to it.start, "end" to if (it.timing == "fixed") it.end else "", "nick" to it.moderator.trim(), "topic" to it.topic.orEmpty().trim())) }
    }
    private fun receipt(data: Map<*, *>, command: Map<*, *>): ScheduleSaved? {
        if (data["state"] != "applied" || data["saved"] != true || data["commandId"] != command["commandId"]) return null
        val revision = data["firebaseRevision"] as? Number ?: return null
        if (revision.toDouble() != revision.toInt().toDouble() || revision.toInt() < 1) return null
        return ScheduleSaved(command["week"] as String, revision.toInt(), data["movedToWeek"] as? String)
    }
    private suspend fun transmit(command: Map<String, Any>, owner: String): ScheduleSaved {
        try {
            val result = receipt(call("submitScheduleChange", command), command) ?: throw ScheduleEditorException(EditorProblem.UNCERTAIN)
            clearReceipt(owner)
            return result
        } catch (error: Exception) {
            if (error is CancellationException) throw error // Der persistierte Beleg bleibt prüfbar.
            val problem = (error as? ScheduleEditorException)?.problem
            if (problem in setOf(EditorProblem.CONFLICT, EditorProblem.INVALID, EditorProblem.NOT_FOUND, EditorProblem.NOT_AUTHORIZED)) {
                clearReceipt(owner)
                if (problem == EditorProblem.NOT_AUTHORIZED) signOut()
                throw error
            }
            val confirmed = try { receipt(call("getScheduleChangeStatus", mapOf("commandId" to command.getValue("commandId"))), command) }
                catch (cancelled: CancellationException) { throw cancelled }
                catch (_: Exception) { null }
            if (confirmed != null) { clearReceipt(owner); return confirmed }
            throw ScheduleEditorException(EditorProblem.UNCERTAIN)
        }
    }
    override suspend fun submit(change: ScheduleChange): ScheduleSaved = mutex.withLock {
        access()
        if (!session.value.allowed) throw ScheduleEditorException(EditorProblem.NOT_AUTHORIZED)
        val owner = key()
        if (journal.contains(owner)) throw ScheduleEditorException(EditorProblem.UNCERTAIN)
        val command = payload(change)
        withContext(Dispatchers.IO) { check(journal.edit().putString(owner, JSONObject(command).toString()).commit()) }
        transmit(command, owner)
    }
    override suspend fun recover(): ScheduleSaved? = mutex.withLock {
        access()
        if (!session.value.allowed) throw ScheduleEditorException(EditorProblem.NOT_AUTHORIZED)
        val owner = key()
        val raw = journal.getString(owner, null) ?: return@withLock null
        fun map(json: JSONObject): Map<String, Any> = json.keys().asSequence().associateWith { name ->
            json.get(name).let { if (it is JSONObject) map(it) else it }
        }
        val command = map(JSONObject(raw))
        val result = receipt(call("getScheduleChangeStatus", mapOf("commandId" to command.getValue("commandId"))), command)
        if (result != null) { clearReceipt(owner); result }
        else transmit(command, owner) // Explizite Wiederholung mit derselben Kennung und demselben Inhalt.
    }
}
