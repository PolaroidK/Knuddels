package de.solvex.radiomischwerk.data.station

import com.google.firebase.FirebaseApp
import com.google.firebase.functions.FirebaseFunctions
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.TimeoutCancellationException
import de.solvex.radiomischwerk.model.PublicRadioDataSource
import de.solvex.radiomischwerk.model.PublicSchedule
import de.solvex.radiomischwerk.model.PublicTeam
import de.solvex.radiomischwerk.model.PublicPageContent
import de.solvex.radiomischwerk.model.PublicContentRevisions
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

class FirebaseRadioPublicDataSource(
    app: FirebaseApp,
    region: String,
    functionsEmulatorHost: String? = null,
    functionsEmulatorPort: Int = 5001,
    private val authenticate: suspend () -> Unit = {},
    storageEmulatorOrigin: String? = null,
) : PublicRadioDataSource {
    internal val photoEmulator = storageEmulatorOrigin?.let { PublicPhotoEmulator(checkNotNull(app.options.projectId), it) }
    private val functions = FirebaseFunctions.getInstance(app, region)
    private val firestore = FirebaseFirestore.getInstance(app)

    init {
        functionsEmulatorHost?.takeIf(String::isNotBlank)?.let { functions.useEmulator(it, functionsEmulatorPort) }
    }

    override suspend fun getSchedule(monday: String): PublicSchedule =
        PublicRadioResponseParser.schedule(call("getPublicSchedule", mapOf("week" to monday)), monday)

    override suspend fun getTeam(): PublicTeam = PublicRadioResponseParser.team(call("getPublicTeam"), photoEmulator)

    override suspend fun getPageContent(pageId: String): PublicPageContent =
        PublicContentParser.page(call("getPublicPageContent", mapOf("pageId" to pageId)), pageId)

    override fun observeContentRevisions(): Flow<PublicContentRevisions> = callbackFlow {
        withTimeout(StationEndpoints.requestTimeoutMillis.toLong()) { authenticate() }
        val listener = firestore.document("publicContent/revisions").addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            if (error != null) { close(error); return@addSnapshotListener }
            if (snapshot == null || snapshot.metadata.isFromCache || snapshot.metadata.hasPendingWrites()) return@addSnapshotListener
            // Ein noch nicht angelegtes Dokument bedeutet „keine Revisionen“; ein vorhandenes braucht schemaVersion 1.
            try { trySend(snapshot.data?.let(PublicContentParser::revisions) ?: PublicContentParser.noRevisions()) }
            catch (invalid: Exception) { close(invalid) }
        }
        awaitClose { listener.remove() }
    }

    private suspend fun call(name: String, payload: Map<String, Any> = emptyMap()): Map<*, *> = try {
        withTimeout(StationEndpoints.requestTimeoutMillis.toLong()) {
            authenticate()
            (functions.getHttpsCallable(name).call(payload).await().data as? Map<*, *>)
                ?: throw IllegalStateException("Ungültige Antwort von $name")
        }
    } catch (_: TimeoutCancellationException) {
        throw IllegalStateException("Öffentliche Daten antworten nicht rechtzeitig")
    }

}
