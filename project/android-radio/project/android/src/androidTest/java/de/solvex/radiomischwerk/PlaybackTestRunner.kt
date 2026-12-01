package de.solvex.radiomischwerk

import android.app.Application
import android.content.Context
import androidx.test.runner.AndroidJUnitRunner
import de.solvex.radiomischwerk.data.station.StationRepository
import de.solvex.radiomischwerk.data.station.DefaultStationRepository
import de.solvex.radiomischwerk.data.station.CachedPublicRadioRepository
import androidx.test.platform.app.InstrumentationRegistry
import de.solvex.radiomischwerk.feature.playback.PlaybackServiceDependencies
import de.solvex.radiomischwerk.feature.playback.PlaybackMilestone
import de.solvex.radiomischwerk.data.relay.FakeWishRelayApi
import de.solvex.radiomischwerk.feature.wishbox.WishboxDependencies
import de.solvex.radiomischwerk.feature.wishbox.WearWishStateSync
import de.solvex.radiomischwerk.feature.wishbox.WishStatusTracker
import de.solvex.radiomischwerk.model.PublicRadioDependencies
import de.solvex.radiomischwerk.model.PublicRadioDataSource
import de.solvex.radiomischwerk.model.PublicSchedule
import de.solvex.radiomischwerk.model.PublicTeam
import de.solvex.radiomischwerk.model.PublicTeamMember
import de.solvex.radiomischwerk.model.BroadcastMode
import de.solvex.radiomischwerk.model.StationSnapshot
import de.solvex.radiomischwerk.model.StationStatus
import de.solvex.radiomischwerk.model.TrackMetadata
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

class PlaybackTestRunner : AndroidJUnitRunner() {
    override fun newApplication(cl: ClassLoader, className: String, context: Context): Application =
        super.newApplication(cl, PlaybackTestApplication::class.java.name, context)
}

class PlaybackTestApplication : Application(), PlaybackServiceDependencies, WishboxDependencies, PublicRadioDependencies, de.solvex.radiomischwerk.model.SongRatingsDependencies,
    de.solvex.radiomischwerk.feature.playerui.StartupPresentationOwner, de.solvex.radiomischwerk.model.SeasonalAppearanceDependencies {
    override val seasonalAppearanceRepository by lazy { SeasonalAppearanceWiring.create(this) }
    @Volatile var timerTestNow: Long? = null
    override val sleepTimerElapsedRealtime: () -> Long = { timerTestNow ?: android.os.SystemClock.elapsedRealtime() }
    override val startupPresentation = de.solvex.radiomischwerk.feature.playerui.StartupPresentationState(initiallyComplete = true)
    override val songRatingsRepository = FakeSongRatingsRepository()
    // Medien-/Navigationstests brauchen keinen endlos animierten Demo-Lauftext.
    // Dessen Bedienung wird getrennt mit einer kontrollierten Compose-Uhr geprüft.
    override val wishRelayApi = FakeWishRelayApi().apply { ticker = null }
    override val wearWishStateSync by lazy { WearWishStateSync(this) }
    override val wishStatusTracker by lazy { WishStatusTracker(this, wishRelayApi, wearWishStateSync) }
    override val publicRadioDataSource by lazy { CachedPublicRadioRepository(
        if (InstrumentationRegistry.getArguments().getString("captureScreenshots") == "true" &&
            assets.list("")?.contains("public-radio-preview.json") == true) {
            de.solvex.radiomischwerk.data.station.AssetPublicRadioPreviewDataSource(this)
        } else object : PublicRadioDataSource {
        override suspend fun getSchedule(monday: String) = PublicSchedule(monday, true, 1, emptyList())
        override suspend fun getTeam() = PublicTeam(true, 1, listOf(PublicTeamMember("Beispielmoderation")))
    }) }
    var playerScreenVisible = false
    val stationHistory = MutableStateFlow(TrackHistorySnapshot(isLoading = false))
    val stationSnapshot = MutableStateFlow(
        StationSnapshot(
            status = StationStatus.ONLINE,
            mode = BroadcastMode.AUTODJ,
            track = TrackMetadata("Testsignal", "Lokale Audiodatei"),
            updatedAtEpochMillis = 1,
        ),
    )
    override var stationRepository: StationRepository = object : StationRepository {
        override val snapshot: StateFlow<StationSnapshot> = stationSnapshot
        override val history = stationHistory
        override suspend fun refreshStatus() = Unit
        override fun setScreenVisible(visible: Boolean) { playerScreenVisible = visible }
        override fun setPlaybackWanted(wanted: Boolean) = Unit
        override fun startObserving() = Unit
        override fun stopObserving() = Unit
    }
    override lateinit var playbackStreamUri: String
    @Volatile override var playbackMilestones: ((PlaybackMilestone, Long) -> Unit)? = null

    override fun onCreate() {
        super.onCreate()
        publicRadioRepository?.preload()
        val args = InstrumentationRegistry.getArguments()
        if (args.getString("playbackStartupProbe") == "true" && args.getString("realStation") == "true") {
            stationRepository = DefaultStationRepository(this)
        }
        // Echter Decoder und AudioTrack, aber ohne Abhängigkeit von Sender und Internet.
        val sampleRate = 8_000
        val dataSize = sampleRate * 60 * 2
        val wav = ByteBuffer.allocate(44 + dataSize).order(ByteOrder.LITTLE_ENDIAN).apply {
            put("RIFF".toByteArray()); putInt(36 + dataSize); put("WAVEfmt ".toByteArray())
            putInt(16); putShort(1); putShort(1); putInt(sampleRate); putInt(sampleRate * 2)
            putShort(2); putShort(16); put("data".toByteArray()); putInt(dataSize)
            repeat(dataSize / 2) { sample ->
                putShort((kotlin.math.sin(2 * Math.PI * 220 * sample / sampleRate) * 32).toInt().toShort())
            }
        }.array()
        val audioFile = File(cacheDir, "playback-test.wav").apply { writeBytes(wav) }
        playbackStreamUri = audioFile.toURI().toString()
    }
}
