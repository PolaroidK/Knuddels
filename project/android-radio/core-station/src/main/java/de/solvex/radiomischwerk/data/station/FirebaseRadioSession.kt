package de.solvex.radiomischwerk.data.station

import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await

/** Wunschbox und Bewertungen teilen die bestehende anonyme Firebase-Sitzung. */
class FirebaseRadioSession internal constructor(
    private val hasUser: () -> Boolean,
    private val restore: suspend () -> Unit = {},
    private val signIn: suspend () -> Unit,
) {
    private val mutex = Mutex()
    suspend fun ensureAuthenticated() = mutex.withLock {
        restore()
        if (!hasUser()) signIn()
    }

    constructor(app: FirebaseApp, emulatorHost: String? = null, emulatorPort: Int = 9099) : this(
        hasUser = FirebaseAuth.getInstance(app).let { auth ->
            emulatorHost?.takeIf(String::isNotBlank)?.let { auth.useEmulator(it, emulatorPort) }
            val hasUser: () -> Boolean = { auth.currentUser != null }
            hasUser
        },
        restore = {
            val auth = FirebaseAuth.getInstance(app)
            val user = auth.currentUser
            if (user?.isAnonymous == true) {
                try { user.getIdToken(true).await() }
                catch (error: FirebaseException) {
                    val removedCodes = setOf("ERROR_USER_NOT_FOUND", "ERROR_USER_TOKEN_EXPIRED", "ERROR_INVALID_USER_TOKEN")
                    var removed = (error as? FirebaseAuthException)?.errorCode in removedCodes
                    if (!removed) {
                        // Manche SDK-/Emulatorstände melden nur einen allgemeinen Tokenfehler.
                        // Erst eine unabhängige Kontoprüfung darf daraus eine Löschung ableiten.
                        if (error.javaClass != FirebaseException::class.java) throw error
                        try { user.reload().await() }
                        catch (reloadError: FirebaseAuthException) { removed = reloadError.errorCode in removedCodes }
                        if (!removed) throw error
                    }
                    if (auth.currentUser?.uid == user.uid) auth.signOut()
                }
            }
        },
        signIn = { FirebaseAuth.getInstance(app).signInAnonymously().await(); Unit },
    )
}
