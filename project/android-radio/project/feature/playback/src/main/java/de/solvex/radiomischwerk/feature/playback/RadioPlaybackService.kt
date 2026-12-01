package de.solvex.radiomischwerk.feature.playback

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.Bundle
import android.provider.Settings
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import de.solvex.radiomischwerk.core.design.R as DesignR
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionError
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.ListenableFuture
import de.solvex.radiomischwerk.feature.playback.R
import de.solvex.radiomischwerk.data.station.StationRepository
import de.solvex.radiomischwerk.model.TrackMetadata
import com.google.common.util.concurrent.Futures
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Media3-Wiedergabedienst. Er verdrahtet Player, MediaSession, Schlaftimer, Netzwerküberwachung
 * und Zustandsautomat; die Teilaufgaben liegen in [PlaybackPlayerFactory], [SleepTimerController],
 * [NetworkAvailabilityMonitor] und [PlaybackCommands].
 */
@UnstableApi
class RadioPlaybackService : MediaSessionService() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var repository: StationRepository
    private lateinit var player: ExoPlayer
    private lateinit var sleepTimer: SleepTimerController
    private lateinit var networkMonitor: NetworkAvailabilityMonitor
    private var mediaSession: MediaSession? = null
    private var current = PlaybackSnapshot()
    private var timeoutRunnable: Runnable? = null
    private var networkLossTimeoutRunnable: Runnable? = null
    private var retryRunnable: Runnable? = null
    private var cachedArtworkData: ByteArray? = null
    private var noisyReceiverRegistered = false
    private val pendingEvents = ArrayDeque<PlaybackEvent>()
    private var handlingEvent = false
    private var destroyed = false
    private fun timerNow() = (application as PlaybackServiceDependencies).sleepTimerElapsedRealtime?.invoke() ?: SystemClock.elapsedRealtime()
    private fun bootCount() = Settings.Global.getInt(contentResolver, Settings.Global.BOOT_COUNT, -1)

    private val noisyReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == AudioBecomingNoisyAction) stopPlayback()
        }
    }

    override fun onCreate() {
        super.onCreate()
        repository = (application as PlaybackServiceDependencies).stationRepository
        // Ohne App-Regler übernimmt Android die Lautstärke; alte 50-%-Werte nicht fortführen.
        current = current.copy(volume = PlaybackDefaults.initialVolume, muted = false)
        player = PlaybackPlayerFactory.create(this, ::reportMilestone)
        player.volume = current.volume
        player.addListener(playerListener)
        val sessionPlayer = RadioSessionPlayer(player, onPlay = ::startPlayback, onStop = ::stopPlayback,
            onVolume = ::setPlaybackVolume)
        sleepTimer = SleepTimerController(
            store = PreferencesSleepTimerStore(getSharedPreferences(PREFERENCES, MODE_PRIVATE)),
            now = ::timerNow,
            bootCount = ::bootCount,
            scope = scope,
            listener = object : SleepTimerController.Listener {
                override fun onTimerTick(displayChanged: Boolean) {
                    applyEffectiveVolume()
                    if (displayChanged) {
                        current = current.copy(sleepTimer = sleepTimer.state)
                        publish()
                    }
                }

                override fun onTimerExpired() = stopPlayback()
            },
        )

        val provider = DefaultMediaNotificationProvider.Builder(this)
            .setChannelId(NOTIFICATION_CHANNEL_ID)
            .setChannelName(R.string.media_channel_name)
            .build()
            .apply { setSmallIcon(R.drawable.ic_notification_vinyl) }
        setMediaNotificationProvider(provider)
        mediaSession = MediaSession.Builder(this, sessionPlayer)
            .setCallback(sessionCallback)
            .build()
        observeStation()
        networkMonitor = NetworkAvailabilityMonitor(this,
            onLost = { dispatch(PlaybackEvent.NetworkLost) },
            onAvailable = { dispatch(PlaybackEvent.NetworkAvailable) })
        networkMonitor.start()
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(noisyReceiver, IntentFilter(AudioBecomingNoisyAction), RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(noisyReceiver, IntentFilter(AudioBecomingNoisyAction))
        }
        noisyReceiverRegistered = true
        preloadArtwork()
        sleepTimer.restore()
        publish()
    }

    private val sessionCallback = object : MediaSession.Callback {
        override fun onConnect(session: MediaSession, controller: MediaSession.ControllerInfo): MediaSession.ConnectionResult {
            val commands = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS.buildUpon()
            if (controller.packageName == packageName) commands.add(PlaybackCommands.timerCommand)
            return MediaSession.ConnectionResult.AcceptedResultBuilder(session).setAvailableSessionCommands(commands.build()).build()
        }

        override fun onCustomCommand(session: MediaSession, controller: MediaSession.ControllerInfo,
            customCommand: SessionCommand, args: Bundle): ListenableFuture<SessionResult> {
            if (customCommand.customAction != PlaybackCommands.TIMER_ACTION || controller.packageName != packageName)
                return Futures.immediateFuture(SessionResult(SessionError.ERROR_PERMISSION_DENIED))
            val request = PlaybackCommands.decodeTimer(args)
                ?: return Futures.immediateFuture(SessionResult(SessionError.ERROR_BAD_VALUE))
            configureTimer(request.minutes, request.fadeOut)
            return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
        }

        override fun onPlaybackResumption(
            mediaSession: MediaSession,
            controller: MediaSession.ControllerInfo,
            isForPlayback: Boolean,
        ) = Futures.immediateFuture(
            MediaSession.MediaItemsWithStartPosition(
                listOf(mediaItem(repository.snapshot.value.track)),
                0,
                C.TIME_UNSET,
            ),
        )
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession

    private fun reportMilestone(milestone: PlaybackMilestone, atElapsedMillis: Long?) {
        val observer = (application as PlaybackServiceDependencies).playbackMilestones ?: return
        observer(milestone, atElapsedMillis ?: SystemClock.elapsedRealtime())
    }

    private fun observeStation() {
        scope.launch {
            repository.snapshot.collectLatest { station ->
                val trackChanged = current.track != station.track
                current = current.copy(track = station.track)
                dispatch(PlaybackEvent.StationStatusChanged(station.status))
                if (trackChanged) {
                    player.currentMediaItem?.let { item ->
                        // Gleiche Medienquelle: Metadaten wechseln, die Audiowiedergabe läuft weiter.
                        player.replaceMediaItem(
                            player.currentMediaItemIndex,
                            item.buildUpon().setMediaMetadata(mediaMetadata(station.track)).build(),
                        )
                    }
                }
            }
        }
    }

    private fun stopPlayback() {
        clearTimer(restoreVolume = false)
        dispatch(PlaybackEvent.StopRequested)
    }

    private fun startPlayback() {
        if (sleepTimer.isExpired) clearTimer()
        if (current.wantsPlayback && player.playWhenReady) return
        // Media3 hat bei einer Wiederaufnahme bereits einen frischen MediaItem vorbereitet.
        val preparedBySession = player.mediaItemCount > 0 && player.playbackState != Player.STATE_IDLE
        dispatch(
            if (preparedBySession) PlaybackEvent.PlayerPlayRequested(repository.snapshot.value.status)
            else PlaybackEvent.PlayRequested(repository.snapshot.value.status),
        )
        if (current.wantsPlayback) player.playWhenReady = true
    }

    private fun setPlaybackVolume(volume: Float) {
        val requested = volume.coerceIn(0f, 1f)
        current = if (requested == 0f) current.copy(muted = true)
        else current.copy(volume = requested, muted = false)
        applyEffectiveVolume()
        publish()
    }

    private fun applyEffectiveVolume() {
        val target = if (current.muted) 0f else current.volume * sleepTimer.gain
        if (player.volume != target) player.volume = target
    }

    private fun configureTimer(minutes: Int?, fade: Boolean) {
        sleepTimer.configure(minutes, fade)
        applyEffectiveVolume()
        current = current.copy(sleepTimer = sleepTimer.state)
        publish()
    }

    private fun clearTimer(restoreVolume: Boolean = true) {
        sleepTimer.clear()
        current = current.copy(sleepTimer = null)
        if (restoreVolume) applyEffectiveVolume()
    }

    private fun mediaMetadata(track: TrackMetadata?): MediaMetadata = MediaMetadata.Builder()
            .setTitle(track?.title)
            .setArtist(track?.artist)
            .apply { cachedArtworkData?.let { setArtworkData(it, MediaMetadata.PICTURE_TYPE_FRONT_COVER) } }
            .build()

    private fun mediaItem(track: TrackMetadata?): MediaItem {
        return MediaItem.Builder()
            .setUri((application as PlaybackServiceDependencies).playbackStreamUri)
            .setMediaId(PlaybackDefaults.streamUrl)
            .setMediaMetadata(mediaMetadata(track))
            .build()
    }

    // openRawResource liest hier bewusst die unveränderten PNG-Dateibytes aus drawable-nodpi.
    @android.annotation.SuppressLint("ResourceType")
    private fun preloadArtwork() {
        scope.launch {
            val bytes = withContext(Dispatchers.IO) {
                resources.openRawResource(DesignR.drawable.mischwerk_logo_512).use { it.readBytes() }
            }
            cachedArtworkData = bytes
            player.currentMediaItem?.let { item ->
                player.replaceMediaItem(player.currentMediaItemIndex,
                    item.buildUpon().setMediaMetadata(mediaMetadata(current.track)).build())
            }
        }
    }

    private fun armPlaybackTimeout() {
        cancelPlaybackTimeout()
        val timeout = Runnable {
            if (current.wantsPlayback && !player.isPlaying) dispatch(PlaybackEvent.ConnectionTimedOut)
        }
        timeoutRunnable = timeout
        mainHandler.postDelayed(timeout, PlaybackDefaults.connectionTimeoutMillis)
    }

    private fun cancelPlaybackTimeout() {
        timeoutRunnable?.let(mainHandler::removeCallbacks)
        timeoutRunnable = null
    }

    private fun armNetworkLossTimeout() {
        cancelNetworkLossTimeout()
        val timeout = Runnable {
            if (current.wantsPlayback && current.networkLost) dispatch(PlaybackEvent.NetworkLossTimedOut)
        }
        networkLossTimeoutRunnable = timeout
        mainHandler.postDelayed(timeout, PlaybackDefaults.networkLossTimeoutMillis)
    }

    private fun cancelNetworkLossTimeout() {
        networkLossTimeoutRunnable?.let(mainHandler::removeCallbacks)
        networkLossTimeoutRunnable = null
    }

    private fun scheduleRetry(delayMillis: Long) {
        retryRunnable?.let(mainHandler::removeCallbacks)
        val retry = Runnable {
            retryRunnable = null
            dispatch(PlaybackEvent.RetryDue)
        }
        retryRunnable = retry
        mainHandler.postDelayed(retry, delayMillis)
    }

    private fun dispatch(event: PlaybackEvent) {
        if (destroyed) return
        if (Looper.myLooper() != mainHandler.looper) {
            mainHandler.post { dispatch(event) }
            return
        }
        pendingEvents.addLast(event)
        if (handlingEvent) return
        handlingEvent = true
        try {
            // Player-Effekte können sofort weitere Callbacks auslösen. Erst den Übergang beenden.
            while (pendingEvents.isNotEmpty()) {
                val oldWantsPlayback = current.wantsPlayback
                val transition = PlaybackStateMachine.reduce(current, pendingEvents.removeFirst())
                current = transition.state
                if (oldWantsPlayback != current.wantsPlayback) {
                    repository.setPlaybackWanted(current.wantsPlayback)
                }
                transition.effects.forEach(::applyEffect)
                publish()
            }
        } finally {
            handlingEvent = false
        }
    }

    private fun applyEffect(effect: PlaybackEffect) {
        when (effect) {
            PlaybackEffect.StartFreshStream -> {
                player.setMediaItem(mediaItem(repository.snapshot.value.track))
                player.prepare()
                player.playWhenReady = true
            }
            PlaybackEffect.StopAndClear -> {
                player.playWhenReady = false
                player.stop()
                player.clearMediaItems()
                player.volume = current.volume
            }
            PlaybackEffect.SchedulePlaybackTimeout -> armPlaybackTimeout()
            PlaybackEffect.CancelPlaybackTimeout -> cancelPlaybackTimeout()
            PlaybackEffect.ScheduleNetworkLossTimeout -> armNetworkLossTimeout()
            PlaybackEffect.CancelNetworkLossTimeout -> cancelNetworkLossTimeout()
            is PlaybackEffect.ScheduleRetry -> scheduleRetry(effect.delayMillis)
            PlaybackEffect.RefreshStationStatus -> scope.launch { repository.refreshStatus() }
        }
    }

    private fun publish() = PlaybackServiceState.publish(current)

    private val playerListener = object : Player.Listener {
        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
            if (!playWhenReady && current.wantsPlayback) {
                dispatch(PlaybackEvent.StopRequested)
            }
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (isPlaying) {
                dispatch(PlaybackEvent.AudioStarted)
            } else {
                dispatch(PlaybackEvent.AudioStopped)
                if (!player.playWhenReady && current.wantsPlayback) dispatch(PlaybackEvent.StopRequested)
            }
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            when (playbackState) {
                Player.STATE_BUFFERING -> {
                    dispatch(PlaybackEvent.Buffering)
                }
                Player.STATE_READY -> {
                    dispatch(PlaybackEvent.PlayerReady)
                }
                Player.STATE_IDLE -> Unit
            }
        }

        override fun onPlayerError(error: PlaybackException) {
            dispatch(PlaybackEvent.StreamFailed)
        }
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Maßgeblich ist der Wiedergabewunsch: Verbinden, Nachpuffern und Neuversuch laufen weiter.
        if (!current.wantsPlayback) stopSelf()
    }

    override fun onDestroy() {
        // Dienstabbau darf eine noch gültige Frist nicht durch eine neue volle Laufzeit ersetzen.
        dispatch(PlaybackEvent.StopRequested)
        destroyed = true
        pendingEvents.clear()
        cancelPlaybackTimeout()
        cancelNetworkLossTimeout()
        retryRunnable?.let(mainHandler::removeCallbacks)
        retryRunnable = null
        networkMonitor.stop()
        if (noisyReceiverRegistered) unregisterReceiver(noisyReceiver)
        repository.setPlaybackWanted(false)
        scope.cancel()
        mediaSession?.run { player.release(); release() } ?: player.release()
        super.onDestroy()
    }

    companion object {
        private const val NOTIFICATION_CHANNEL_ID = "radio_playback"
        private const val PREFERENCES = "playback_preferences"
        private const val AudioBecomingNoisyAction = "android.media.AUDIO_BECOMING_NOISY"
    }
}
