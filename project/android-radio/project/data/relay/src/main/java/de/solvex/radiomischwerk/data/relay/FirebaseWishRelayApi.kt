package de.solvex.radiomischwerk.data.relay

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.Timestamp
import de.solvex.radiomischwerk.model.WishReceipt
import de.solvex.radiomischwerk.model.RadioTicker
import de.solvex.radiomischwerk.model.TickerDirection
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishSubmission
import de.solvex.radiomischwerk.model.WishboxStatus
import de.solvex.radiomischwerk.model.WishboxFreshness
import de.solvex.radiomischwerk.model.withDeliveryTimeout
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.retryWhen
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.CancellationException

/** Android client for the Firebase callable-function contract documented in FIREBASE-ANDROID-EINRICHTUNG.md. */
class FirebaseWishRelayApi(
    app: FirebaseApp,
    region: String,
    authEmulatorHost: String? = null,
    authEmulatorPort: Int = 9099,
    firestoreEmulatorHost: String? = null,
    firestoreEmulatorPort: Int = 8080,
    functionsEmulatorHost: String? = null,
    functionsEmulatorPort: Int = 5001,
    private val authenticate: (suspend () -> Unit)? = null,
) : WishRelayApi {
    private val auth = FirebaseAuth.getInstance(app)
    private val firestore = FirebaseFirestore.getInstance(app)
    private val functions = FirebaseFunctions.getInstance(app, region)
    private val authMutex = Mutex()

    init {
        authEmulatorHost?.takeIf(String::isNotBlank)?.let { auth.useEmulator(it, authEmulatorPort) }
        firestoreEmulatorHost?.takeIf(String::isNotBlank)?.let { firestore.useEmulator(it, firestoreEmulatorPort) }
        functionsEmulatorHost?.takeIf(String::isNotBlank)?.let { functions.useEmulator(it, functionsEmulatorPort) }
    }

    override suspend fun getStatus(): WishboxStatus = firestoreRead {
        val snapshot = firestore.document("station/current").get(Source.SERVER).await()
        validatedStation(snapshot)
    }

    override fun observeStatus(): Flow<WishboxStatus?> = callbackFlow {
        var generation = 0L
        val listener = firestore.document("station/current").addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            val requestGeneration = ++generation
            if (error != null) { close(error); return@addSnapshotListener }
            if (snapshot == null || snapshot.metadata.isFromCache || snapshot.metadata.hasPendingWrites()) {
                trySend(null)
            } else {
                launch {
                    val status = try { validatedStation(snapshot) } catch (cancelled: CancellationException) { throw cancelled }
                        catch (_: Exception) { null }
                    if (requestGeneration == generation) trySend(status)
                }
            }
        }
        awaitClose { listener.remove() }
    }.retryWhen { _, _ -> emit(null); delay(5_000); true }.onStart { emit(null) }

    private suspend fun validatedStation(snapshot: DocumentSnapshot): WishboxStatus {
        val preliminary = parseStation(snapshot)
        if (snapshot.getLong("contractVersion") != 2L) return preliminary
        // Öffentliche Prüfung erzeugt keine Gastkennung. Der Server prüft zusätzlich
        // aktuelle Kontosperre, Freigabe und private Nick-/Zielbindung.
        val result = functions.getHttpsCallable("getWishboxStatus").call(emptyMap<String, Any>()).await().data as? Map<*, *>
            ?: throw invalidResponse()
        val now = System.currentTimeMillis()
        val updatedAt = (result["updatedAt"] as? Number)?.toLong() ?: 0L
        val onAir = result.requiredBoolean("onAir")
        val deadline = (result["validUntil"] as? Number)?.toLong()
        if (!WishboxFreshness.isFresh(updatedAt, now) || (onAir && (deadline ?: 0L) <= now)) throw unavailable()
        return WishboxStatus(
            wishboxOpen = result.requiredBoolean("wishboxOpen"), onAir = onAir,
            moderatorNick = result.nullableString("moderatorNick"), topic = result.nullableString("topic"),
            updatedAtEpochMillis = updatedAt, serverTimeEpochMillis = (result["serverTime"] as? Number)?.toLong() ?: now,
            ticker = result["ticker"].asRadioTicker(), validUntilEpochMillis = deadline.takeIf { onAir },
        )
    }

    private fun parseStation(snapshot: DocumentSnapshot): WishboxStatus {
        val now = System.currentTimeMillis()
        val updatedAt = snapshot.getTimestamp("updatedAt").epochMillisOrZero()
        val serverTime = snapshot.getTimestamp("serverTime").epochMillisOrZero()
        // Bekannte Grenze: Die absolute Frischeprüfung benötigt eine korrekt gestellte Geräteuhr.
        // Gespeicherte serverTime ist keine aktuelle Serveruhr und darf alte Daten nicht neu verjüngen.
        val version2 = snapshot.getLong("contractVersion") == 2L
        val validUntil = snapshot.getLong("validUntil")
        if (!snapshot.exists() || !WishboxFreshness.isFresh(updatedAt, now) ||
            (version2 && (snapshot.getString("broadcastState") == "unknown" ||
                snapshot.getBoolean("onAir") == true && (validUntil ?: 0L) <= now))) {
            throw unavailable()
        }
        return WishboxStatus(
            wishboxOpen = snapshot.getBoolean("wishboxOpen") ?: throw invalidResponse(),
            onAir = snapshot.getBoolean("onAir") ?: throw invalidResponse(),
            moderatorNick = snapshot.getString("moderatorNick"),
            topic = snapshot.getString("topic"),
            updatedAtEpochMillis = updatedAt,
            serverTimeEpochMillis = serverTime.takeIf { it > 0L } ?: now,
            ticker = snapshot.get("ticker").asRadioTicker(),
            validUntilEpochMillis = if (version2 && snapshot.getBoolean("onAir") == true) validUntil else null,
        )
    }

    override suspend fun submitWish(submission: WishSubmission): WishReceipt = relayCall(
        name = "submitWish",
        payload = mapOf(
            "submissionId" to submission.submissionId,
            "text" to submission.text,
            "displayName" to submission.displayName,
            "origin" to "android",
        ),
    ) { result ->
        WishReceipt(
            accepted = result.requiredBoolean("accepted"),
            message = result.requiredString("message"),
            submissionId = submission.submissionId,
            status = parseStatus(
                result.requiredString("state"),
                (result["position"] as? Number)?.toInt(),
                (result["deliveryDeadlineAt"] as? Number)?.toLong(),
            ),
        )
    }

    override suspend fun getWishStatus(submissionId: String): WishStatus = firestoreRead {
        if (!SUBMISSION_ID.matches(submissionId)) throw invalidResponse()
        val uid = auth.currentUser?.uid ?: return@firestoreRead WishStatus(WishState.DISCARDED)
        val snapshot = firestore.document("users/$uid/wishStatuses/$submissionId").get(Source.SERVER).await()
        if (!snapshot.exists()) return@firestoreRead WishStatus(WishState.DISCARDED)
        if (snapshot.getLong("wishRevision") != null) {
            val result = functions.getHttpsCallable("getWishStatus").call(mapOf("submissionId" to submissionId)).await().data as? Map<*, *>
                ?: throw invalidResponse()
            if (auth.currentUser?.uid != uid) return@firestoreRead WishStatus(WishState.DISCARDED)
            return@firestoreRead parseStatus(result.requiredString("state"), (result["position"] as? Number)?.toInt(), null)
        }
        val expiresAt = snapshot.getTimestamp("expiresAt").epochMillisOrZero()
        if (expiresAt > 0L && expiresAt <= System.currentTimeMillis()) {
            return@firestoreRead WishStatus(WishState.DISCARDED)
        }
        parseStatus(
            snapshot.getString("state") ?: throw invalidResponse(),
            snapshot.getLong("position")?.toInt(),
            snapshot.getTimestamp("deliveryDeadlineAt").epochMillisOrZero().takeIf { it > 0L },
        )
    }

    override fun observeWishStatus(submissionId: String): Flow<WishStatus?> = callbackFlow<Unit> {
        if (!SUBMISSION_ID.matches(submissionId)) { close(invalidResponse()); return@callbackFlow }
        var own: com.google.firebase.firestore.ListenerRegistration? = null
        var observedUid: String? = null
        val account = FirebaseAuth.AuthStateListener { current ->
            val uid = current.currentUser?.uid
            if (uid != observedUid || own == null) {
                own?.remove(); own = null; observedUid = uid
                if (uid != null) own = firestore.document("users/$uid/wishStatuses/$submissionId")
                    .addSnapshotListener { snapshot, error ->
                        if (auth.currentUser?.uid == uid) {
                            if (error != null) close(error)
                            else if (snapshot != null && !snapshot.metadata.isFromCache) trySend(Unit)
                        }
                    }
                trySend(Unit)
            }
        }
        auth.addAuthStateListener(account)
        var revision: Long? = null
        val signal = firestore.document("station/current").addSnapshotListener { snapshot, error ->
            if (error != null) { close(error); return@addSnapshotListener }
            val current = snapshot?.getLong("queueRevision")
            if (snapshot != null && !snapshot.metadata.isFromCache && current != revision) {
                revision = current
                trySend(Unit)
            }
        }
        trySend(Unit)
        awaitClose { own?.remove(); signal.remove(); auth.removeAuthStateListener(account) }
    }.conflate().map {
        // Ein kanonischer eigener Abruf gleichzeitig; schnelle Folgesignale werden zusammengefasst.
        try { getWishStatus(submissionId) }
        catch (cancelled: CancellationException) { throw cancelled }
        catch (_: Exception) { null }
    }.retryWhen { _, _ -> emit(null); delay(5_000); true }

    private fun parseStatus(stateValue: String, position: Int?, deadline: Long?): WishStatus {
        val state = when (stateValue) {
            "pending" -> WishState.PENDING
            "received" -> WishState.RECEIVED
            "queued" -> WishState.QUEUED
            "preparing" -> WishState.PREPARING
            "playing" -> WishState.PLAYING
            "done" -> WishState.DONE
            "discarded" -> WishState.DISCARDED
            else -> throw invalidResponse()
        }
        return WishStatus(
            state,
            position?.takeIf { it > 0 && (state == WishState.RECEIVED || state == WishState.QUEUED || state == WishState.PREPARING || state == WishState.PLAYING) },
            deadline.takeIf { state == WishState.PENDING },
        ).withDeliveryTimeout(System.currentTimeMillis())
    }

    private suspend fun <T> firestoreRead(block: suspend () -> T): T = try {
        block()
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (error: WishRelayException) {
        throw error
    } catch (error: Exception) {
        throw unavailable()
    }

    private suspend fun <T> relayCall(
        name: String,
        payload: Map<String, Any?> = emptyMap(),
        parse: (Map<*, *>) -> T,
    ): T {
        try {
            ensureAuthenticated()
            val data = functions.getHttpsCallable(name).call(payload).await().data as? Map<*, *>
                ?: throw invalidResponse()
            return parse(data)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: WishRelayException) {
            throw error
        } catch (error: FirebaseFunctionsException) {
            throw relayError(error, name == "submitWish")
        } catch (error: Exception) {
            throw WishRelayException(
                WishRelayException.Code.UNAVAILABLE,
                "Die Wunschbox ist vorübergehend nicht erreichbar.",
            )
        }
    }

    private suspend fun ensureAuthenticated() {
        if (authenticate != null) { authenticate.invoke(); return }
        if (auth.currentUser != null) return
        authMutex.withLock {
            if (auth.currentUser == null) auth.signInAnonymously().await()
        }
    }

    private fun relayError(error: FirebaseFunctionsException, submitting: Boolean): WishRelayException {
        val details = error.details as? Map<*, *>
        val relayCode = (details?.get("relayCode") as? String)?.uppercase()
        val code = when (relayCode ?: error.code.name) {
            "CLOSED", "FAILED_PRECONDITION" -> WishRelayException.Code.CLOSED
            "INVALID", "INVALID_ARGUMENT" -> WishRelayException.Code.INVALID
            "RATE_LIMITED", "RESOURCE_EXHAUSTED" -> WishRelayException.Code.RATE_LIMITED
            else -> WishRelayException.Code.UNAVAILABLE
        }
        val safeMessage = when (code) {
            WishRelayException.Code.CLOSED -> "Die Wunschbox ist deaktiviert."
            WishRelayException.Code.INVALID -> "Der Wunsch konnte nicht geprüft werden."
            WishRelayException.Code.RATE_LIMITED -> "Bitte warte, bevor du erneut sendest."
            else -> "Die Wunschbox ist vorübergehend nicht erreichbar."
        }
        val retryAfter = (details?.get("retryAfterSeconds") as? Number)?.toLong()
        return WishRelayException(
            if (!submitting && code != WishRelayException.Code.UNAVAILABLE) WishRelayException.Code.UNAVAILABLE else code,
            safeMessage,
            retryAfter,
        )
    }

    private fun invalidResponse() = WishRelayException(
        WishRelayException.Code.INVALID_RESPONSE,
        "Die Antwort der Wunschbox ist ungültig.",
    )

    private fun unavailable() = WishRelayException(
        WishRelayException.Code.UNAVAILABLE,
        "Die Wunschbox ist vorübergehend nicht erreichbar.",
    )

    private fun Timestamp?.epochMillisOrZero(): Long = this?.toDate()?.time ?: 0L

    private fun Map<*, *>.requiredBoolean(key: String) = this[key] as? Boolean ?: throw invalidResponse()
    private fun Map<*, *>.requiredString(key: String) = this[key] as? String ?: throw invalidResponse()
    private fun Map<*, *>.nullableString(key: String): String? = when (val value = this[key]) {
        null -> null
        is String -> value
        else -> throw invalidResponse()
    }
    private fun Map<*, *>.nullablePositiveInt(key: String): Int? = when (val value = this[key]) {
        null -> null
        is Number -> value.toInt().takeIf { it > 0 } ?: throw invalidResponse()
        else -> throw invalidResponse()
    }

    companion object {
        private val SUBMISSION_ID = Regex("[a-zA-Z0-9_-]{1,80}")
    }
}

private fun Any?.asRadioTicker(): RadioTicker? {
    val data = this as? Map<*, *> ?: return null
    if (data["enabled"] != true) return null
    val text = (data["text"] as? String)?.trim()?.takeIf(String::isNotEmpty) ?: return null
    if (text.length > 300) return null
    val speed = (data["speed"] as? Number)?.toInt()?.takeIf { it == 32 || it == 48 || it == 72 } ?: return null
    val direction = when (data["direction"] as? String) {
        "left" -> TickerDirection.LEFT
        "right" -> TickerDirection.RIGHT
        else -> return null
    }
    return RadioTicker(text, speed = speed, direction = direction)
}
