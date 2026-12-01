package de.solvex.radiomischwerk

import android.app.Application
import com.google.firebase.FirebaseApp
import de.solvex.radiomischwerk.data.station.DefaultStationRepository
import de.solvex.radiomischwerk.data.station.FirebaseRadioPublicDataSource
import de.solvex.radiomischwerk.data.station.CachedPublicRadioRepository
import de.solvex.radiomischwerk.data.station.AssetPublicRadioPreviewDataSource
import de.solvex.radiomischwerk.data.station.StationRepository
import de.solvex.radiomischwerk.data.relay.FakeWishRelayApi
import de.solvex.radiomischwerk.data.relay.FirebaseWishRelayApi
import de.solvex.radiomischwerk.data.relay.HttpsWishRelayApi
import de.solvex.radiomischwerk.data.relay.WishRelayApi
import de.solvex.radiomischwerk.data.relay.UnconfiguredWishRelayApi
import de.solvex.radiomischwerk.feature.playback.PlaybackServiceDependencies
import de.solvex.radiomischwerk.feature.playback.WearPlayerStateSync
import de.solvex.radiomischwerk.feature.wishbox.WishboxDependencies
import de.solvex.radiomischwerk.feature.wishbox.WearWishStateSync
import de.solvex.radiomischwerk.feature.wishbox.WishStatusTracker
import de.solvex.radiomischwerk.model.PublicRadioDependencies
import de.solvex.radiomischwerk.model.PublicRadioDataSource
import de.solvex.radiomischwerk.model.SongRatingsDependencies
import de.solvex.radiomischwerk.model.SeasonalAppearanceDependencies
import de.solvex.radiomischwerk.data.station.DefaultSongRatingsRepository
import de.solvex.radiomischwerk.data.station.FirebaseSongRatingsApi
import de.solvex.radiomischwerk.data.station.FirebaseRadioSession
import de.solvex.radiomischwerk.feature.playerui.StartupPresentationOwner
import de.solvex.radiomischwerk.feature.playerui.StartupPresentationState

class RadioMischWerkApplication : Application(), PlaybackServiceDependencies, WishboxDependencies, PublicRadioDependencies, SongRatingsDependencies, StartupPresentationOwner, de.solvex.radiomischwerk.model.ScheduleEditorDependencies, SeasonalAppearanceDependencies {
    override val seasonalAppearanceRepository by lazy { SeasonalAppearanceWiring.create(this) }
    override val scheduleEditorRepository by lazy {
        firebaseAppOrNull()?.let { primary ->
            val editorApp = FirebaseApp.getApps(this).firstOrNull { it.name == "schedule-editor" }
                ?: FirebaseApp.initializeApp(this, primary.options, "schedule-editor")
            EditorAppCheckSetup.install(editorApp, primary)
            de.solvex.radiomischwerk.data.station.FirebaseScheduleEditorRepository(this, editorApp,
                BuildConfig.FIREBASE_FUNCTIONS_REGION, BuildConfig.FIREBASE_AUTH_EMULATOR_HOST,
                BuildConfig.FIREBASE_AUTH_EMULATOR_PORT, BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST,
                BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_PORT)
        }
    }
    override val startupPresentation = StartupPresentationState()
    private val radioSession by lazy { firebaseAppOrNull()?.let {
        FirebaseRadioSession(it, BuildConfig.FIREBASE_AUTH_EMULATOR_HOST, BuildConfig.FIREBASE_AUTH_EMULATOR_PORT)
    } }
    override val songRatingsRepository by lazy {
        firebaseAppOrNull()?.let { app -> DefaultSongRatingsRepository(FirebaseSongRatingsApi(app,
            BuildConfig.FIREBASE_FUNCTIONS_REGION,
            functionsEmulatorHost = BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST,
            functionsEmulatorPort = BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_PORT,
            authenticate = { checkNotNull(radioSession).ensureAuthenticated() })) }
    }
    override val stationRepository: StationRepository by lazy {
        DefaultStationRepository(this)
    }
    override val publicRadioDataSource: PublicRadioDataSource? by lazy {
        if (BuildConfig.DEBUG && BuildConfig.PUBLIC_RADIO_USE_PREVIEW_DATA) {
            CachedPublicRadioRepository(this, AssetPublicRadioPreviewDataSource(this), "public_radio_preview_cache_v2")
        } else firebaseAppOrNull()?.let { app ->
            val emulatorTargets = listOf(BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST, BuildConfig.FIREBASE_AUTH_EMULATOR_HOST,
                BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST)
            val cacheName = if (emulatorTargets.any(String::isNotBlank))
                "public_radio_emulator_${app.options.projectId}_${(emulatorTargets.joinToString() + BuildConfig.FIREBASE_FIRESTORE_EMULATOR_PORT + BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_PORT + BuildConfig.FIREBASE_AUTH_EMULATOR_PORT).hashCode().toUInt()}"
                else "public_radio_firebase_${app.options.projectId}"
            CachedPublicRadioRepository(this, FirebaseRadioPublicDataSource(
                app = app,
                region = BuildConfig.FIREBASE_FUNCTIONS_REGION,
                functionsEmulatorHost = BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST,
                functionsEmulatorPort = BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_PORT,
            ), cacheName)
        }
    }
    private lateinit var wearPlayerStateSync: WearPlayerStateSync
    override val wearWishStateSync: WearWishStateSync by lazy { WearWishStateSync(this) }
    override val wishStatusTracker: WishStatusTracker by lazy {
        WishStatusTracker(this, wishRelayApi, wearWishStateSync)
    }

    override fun onCreate() {
        super.onCreate()
        firebaseAppOrNull()?.let(FirebaseAppCheckSetup::install)
        radioSession
        publicRadioRepository?.preload()
        wearPlayerStateSync = WearPlayerStateSync(this, stationRepository)
    }

    override val wishRelayApi: WishRelayApi by lazy {
        val firebaseApp = firebaseAppOrNull()
        when {
            BuildConfig.DEBUG && !BuildConfig.WISH_RELAY_USE_FIREBASE_IN_DEBUG -> FakeWishRelayApi()
            firebaseApp != null -> FirebaseWishRelayApi(
                app = firebaseApp,
                region = BuildConfig.FIREBASE_FUNCTIONS_REGION,
                firestoreEmulatorHost = BuildConfig.FIREBASE_FIRESTORE_EMULATOR_HOST.takeIf(String::isNotBlank),
                firestoreEmulatorPort = BuildConfig.FIREBASE_FIRESTORE_EMULATOR_PORT,
                functionsEmulatorHost = BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_HOST.takeIf(String::isNotBlank),
                functionsEmulatorPort = BuildConfig.FIREBASE_FUNCTIONS_EMULATOR_PORT,
                authenticate = { checkNotNull(radioSession).ensureAuthenticated() },
            )
            BuildConfig.DEBUG -> UnconfiguredWishRelayApi
            else -> BuildConfig.WISH_RELAY_BASE_URL.takeIf(String::isNotBlank)
                ?.let(::HttpsWishRelayApi)
                ?: UnconfiguredWishRelayApi
        }
    }

    private fun firebaseAppOrNull(): FirebaseApp? = if (BuildConfig.FIREBASE_CONFIGURED) {
        runCatching { FirebaseApp.getInstance() }.getOrNull() ?: FirebaseApp.initializeApp(this)
    } else {
        null
    }
}
