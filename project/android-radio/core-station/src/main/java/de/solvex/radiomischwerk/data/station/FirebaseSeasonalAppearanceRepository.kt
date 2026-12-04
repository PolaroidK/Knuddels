package de.solvex.radiomischwerk.data.station

import android.content.Context
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import de.solvex.radiomischwerk.model.SeasonalAppearance
import de.solvex.radiomischwerk.model.SeasonalAppearanceRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** Lesesicht auf appearanceSettings/current, unabhängig vom Firestore-SDK prüfbar. */
internal data class AppearanceSnapshot(val value: Any?, val fromCache: Boolean, val hasPendingWrites: Boolean)

internal fun interface AppearanceDocument {
    /** Meldet Schnappschüsse oder einen endgültigen Listenerfehler; das Ergebnis beendet das Lauschen. */
    fun listen(onEvent: (snapshot: AppearanceSnapshot?, failed: Boolean) -> Unit): () -> Unit
}

internal interface AppearanceCache {
    fun read(): String?
    fun write(value: String)
}

internal interface RetryScheduler {
    fun schedule(delayMillis: Long, action: () -> Unit)
    fun cancelAll()
}

/** Firestore-Ziel und zugehöriger lokaler Cache; [key] trennt Projekte und Emulatorziele. */
internal class AppearanceConnection(val key: String, val document: AppearanceDocument?, val cache: AppearanceCache)

/**
 * Bestätigte saisonale Gestaltung. Startwert ist der zuletzt vom Server bestätigte Cachewert;
 * im Vordergrund lauscht das Repository auf das Firestore-Dokument und meldet sich nach einem
 * endgültigen Listenerfehler mit wachsendem Abstand (1 s bis 30 s) neu an. Nur bestätigte
 * Serverstände ohne ausstehende Schreibvorgänge werden übernommen und zwischengespeichert.
 * Alle Aufrufe laufen auf dem Main-Thread.
 */
class FirebaseSeasonalAppearanceRepository internal constructor(
    private val connect: () -> AppearanceConnection,
    private val scheduler: RetryScheduler,
) : SeasonalAppearanceRepository {
    private val state = MutableStateFlow(SeasonalAppearance.STANDARD)
    private var connection: AppearanceConnection? = null
    private var session: Session? = null

    override val appearance: StateFlow<SeasonalAppearance>
        get() {
            connection(refresh = false)
            return state
        }

    override fun setForeground(foreground: Boolean) {
        if (foreground) {
            if (session != null) return
            // Das Ziel wird je Vordergrundphase neu bestimmt, damit eine neu angelegte Firebase-App greift.
            session = Session(connection(refresh = true)).also(Session::listen)
        } else {
            session?.stop()
            session = null
        }
    }

    private fun connection(refresh: Boolean): AppearanceConnection {
        val known = connection
        if (known != null && !refresh) return known
        val resolved = connect()
        if (known == null || known.key != resolved.key) state.value = SeasonalAppearance.fromWire(resolved.cache.read())
        connection = resolved
        return resolved
    }

    private inner class Session(private val target: AppearanceConnection) {
        private var stopped = false
        private var removeListener: (() -> Unit)? = null
        private var retryDelayMillis = INITIAL_RETRY_MILLIS

        fun listen() {
            val document = target.document
            if (stopped || document == null) return
            removeListener = document.listen { snapshot, failed ->
                if (stopped) return@listen
                if (failed) {
                    // Verbindungsabbrüche behandelt Firestore selbst. Nach einem endgültigen
                    // Listenerfehler (etwa vorübergehend fehlenden Leserechten) neu anmelden.
                    removeListener?.invoke()
                    removeListener = null
                    scheduler.schedule(retryDelayMillis) { listen() }
                    retryDelayMillis = (retryDelayMillis * 2).coerceAtMost(MAX_RETRY_MILLIS)
                } else if (snapshot != null && !snapshot.fromCache && !snapshot.hasPendingWrites) {
                    retryDelayMillis = INITIAL_RETRY_MILLIS
                    val confirmed = SeasonalAppearance.fromWire(snapshot.value)
                    state.value = confirmed
                    if (target.cache.read() != confirmed.wireValue) target.cache.write(confirmed.wireValue)
                }
            }
        }

        fun stop() {
            stopped = true
            scheduler.cancelAll()
            removeListener?.invoke()
            removeListener = null
        }
    }

    companion object {
        private const val INITIAL_RETRY_MILLIS = 1_000L
        private const val MAX_RETRY_MILLIS = 30_000L
        private const val DOCUMENT_PATH = "appearanceSettings/current"
        private const val APPEARANCE_FIELD = "appearance"
        private const val CACHE_KEY = "appearance"

        /**
         * [firestore] liefert die Instanz für die Gestaltung oder null ohne Firebase-Konfiguration;
         * [environment] trennt Server- und Emulatorcache (etwa „server“ oder „emulator_<Host>_<Port>“).
         */
        fun create(context: Context, environment: String, firestore: () -> FirebaseFirestore?): FirebaseSeasonalAppearanceRepository {
            val appContext = context.applicationContext
            return FirebaseSeasonalAppearanceRepository(
                connect = {
                    val instance = firestore()
                    val name = "seasonal_appearance_${instance?.app?.options?.projectId}_$environment"
                    AppearanceConnection(name, instance?.let(::firestoreDocument),
                        PreferencesAppearanceCache(appContext.getSharedPreferences(name, Context.MODE_PRIVATE)))
                },
                scheduler = HandlerRetryScheduler(Handler(Looper.getMainLooper())),
            )
        }

        private fun firestoreDocument(firestore: FirebaseFirestore) = AppearanceDocument { onEvent ->
            val registration = firestore.document(DOCUMENT_PATH).addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                onEvent(snapshot?.let {
                    AppearanceSnapshot(it.get(APPEARANCE_FIELD), it.metadata.isFromCache, it.metadata.hasPendingWrites())
                }, error != null)
            }
            val remove: () -> Unit = { registration.remove() }
            remove
        }
    }

    private class PreferencesAppearanceCache(private val preferences: SharedPreferences) : AppearanceCache {
        override fun read(): String? = preferences.getString(CACHE_KEY, null)
        override fun write(value: String) = preferences.edit().putString(CACHE_KEY, value).apply()
    }

    private class HandlerRetryScheduler(private val handler: Handler) : RetryScheduler {
        override fun schedule(delayMillis: Long, action: () -> Unit) {
            handler.postDelayed(action, delayMillis)
        }

        override fun cancelAll() = handler.removeCallbacksAndMessages(null)
    }
}
