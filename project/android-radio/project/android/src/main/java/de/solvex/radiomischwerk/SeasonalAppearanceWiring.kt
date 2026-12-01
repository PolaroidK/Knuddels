package de.solvex.radiomischwerk

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestore
import de.solvex.radiomischwerk.data.station.FirebaseSeasonalAppearanceRepository

/** Verdrahtet die saisonale Gestaltung mit der Firebase-Konfiguration dieses Builds. */
internal object SeasonalAppearanceWiring {
    private const val EMULATOR_APP_NAME = "appearance-emulator"

    fun create(context: Context): FirebaseSeasonalAppearanceRepository {
        val appContext = context.applicationContext
        val host = BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST
        val environment = if (host.isBlank()) "server" else "emulator_${host}_${BuildConfig.FIREBASE_FIRESTORE_EMULATOR_PORT}"
        return FirebaseSeasonalAppearanceRepository.create(appContext, environment) { firestore(appContext) }
    }

    /** Standardinstanz für den Server; für den Emulator eine eigene App mit derselben Geräteattestierung. */
    private fun firestore(context: Context): FirebaseFirestore? {
        val primary = FirebaseApp.getApps(context).firstOrNull { it.name == FirebaseApp.DEFAULT_APP_NAME }
        if (!BuildConfig.FIREBASE_CONFIGURED || primary == null) return null
        if (BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST.isBlank()) return FirebaseFirestore.getInstance(primary)
        val existing = FirebaseApp.getApps(context).firstOrNull { it.name == EMULATOR_APP_NAME }
        val app = existing ?: FirebaseApp.initializeApp(context, primary.options, EMULATOR_APP_NAME).also {
            EditorAppCheckSetup.install(it, primary)
        }
        return FirebaseFirestore.getInstance(app).also { firestore ->
            if (existing == null) firestore.useEmulator(BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST, BuildConfig.FIREBASE_FIRESTORE_EMULATOR_PORT)
        }
    }
}
