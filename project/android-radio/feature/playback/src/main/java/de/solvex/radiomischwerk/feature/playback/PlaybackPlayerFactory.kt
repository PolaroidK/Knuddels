package de.solvex.radiomischwerk.feature.playback

import android.content.Context
import android.media.AudioTrack
import android.os.SystemClock
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.analytics.AnalyticsListener
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.AudioTrackAudioOutputProvider
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.DefaultAudioTrackBufferSizeProvider
import androidx.media3.exoplayer.source.LoadEventInfo
import androidx.media3.exoplayer.source.MediaLoadData

/** Erzeugt den ExoPlayer für den Live-Stream samt Puffer-, Audioausgabe- und Messkonfiguration. */
@UnstableApi
internal object PlaybackPlayerFactory {
    fun create(context: Context, report: (PlaybackMilestone, Long?) -> Unit): ExoPlayer {
        val renderers = object : DefaultRenderersFactory(context) {
            override fun buildAudioSink(context: Context, enableFloatOutput: Boolean,
                enableAudioTrackPlaybackParams: Boolean): AudioSink {
                val output = AudioTrackAudioOutputProvider.Builder(context)
                    .setAudioTrackBufferSizeProvider(DefaultAudioTrackBufferSizeProvider.Builder()
                        .setTargetPcmBufferDurationUs(PlaybackDefaults.audioOutputBufferMicros).build())
                    .setAudioTrackBuilderModifier { builder, _ -> builder.setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY) }
                    .build()
                return DefaultAudioSink.Builder(context).setEnableFloatOutput(enableFloatOutput)
                    .setEnableAudioOutputPlaybackParameters(enableAudioTrackPlaybackParams)
                    .setAudioOutputProvider(output).build()
            }
        }
        val player = ExoPlayer.Builder(context, renderers)
            .setMediaSourceFactory(PlaybackMediaSources.create(context) { milestone -> report(milestone, null) })
            .setLoadControl(DefaultLoadControl.Builder().setBufferDurationsMs(
                DefaultLoadControl.DEFAULT_MIN_BUFFER_MS,
                DefaultLoadControl.DEFAULT_MAX_BUFFER_MS,
                PlaybackDefaults.startupBufferMillis,
                DefaultLoadControl.DEFAULT_BUFFER_FOR_PLAYBACK_AFTER_REBUFFER_MS,
            ).build())
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .setHandleAudioBecomingNoisy(false)
            .build()
        player.setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                .build(),
            true,
        )
        player.addAnalyticsListener(milestoneListener(report))
        return player
    }

    private fun milestoneListener(report: (PlaybackMilestone, Long?) -> Unit) = object : AnalyticsListener {
        override fun onLoadStarted(eventTime: AnalyticsListener.EventTime, loadEventInfo: LoadEventInfo,
            mediaLoadData: MediaLoadData, retryCount: Int) = report(PlaybackMilestone.LOAD_STARTED, null)
        override fun onDownstreamFormatChanged(eventTime: AnalyticsListener.EventTime, mediaLoadData: MediaLoadData) =
            report(PlaybackMilestone.FORMAT_AVAILABLE, null)
        override fun onAudioDecoderInitialized(eventTime: AnalyticsListener.EventTime, decoderName: String,
            initializedTimestampMs: Long, initializationDurationMs: Long) = report(PlaybackMilestone.DECODER_READY, null)
        override fun onAudioPositionAdvancing(eventTime: AnalyticsListener.EventTime, playoutStartSystemTimeMs: Long) {
            // Media3 liefert den berechneten ersten Ausgabezeitpunkt als Wanduhrzeit,
            // nicht den späteren Callback-Eingang. Für die lokale Messung monoton umrechnen.
            val elapsed = SystemClock.elapsedRealtime() - (System.currentTimeMillis() - playoutStartSystemTimeMs).coerceAtLeast(0L)
            report(PlaybackMilestone.AUDIO_OUTPUT, elapsed)
        }
        override fun onAudioUnderrun(eventTime: AnalyticsListener.EventTime, bufferSize: Int,
            bufferSizeMs: Long, elapsedSinceLastFeedMs: Long) = report(PlaybackMilestone.AUDIO_UNDERRUN, null)
    }
}

/**
 * Player der MediaSession: Wiedergabe-, Stopp- und Lautstärkebefehle laufen über den Dienst,
 * Suchbefehle sind für den Live-Stream deaktiviert.
 */
@UnstableApi
internal class RadioSessionPlayer(
    player: Player,
    private val onPlay: () -> Unit,
    private val onStop: () -> Unit,
    private val onVolume: (Float) -> Unit,
) : ForwardingPlayer(player) {
    override fun play() = onPlay()
    override fun pause() = onStop()
    override fun stop() = onStop()

    override fun setPlayWhenReady(playWhenReady: Boolean) {
        if (playWhenReady) onPlay() else onStop()
    }

    override fun setVolume(volume: Float) = onVolume(volume)

    override fun getAvailableCommands(): Player.Commands = super.getAvailableCommands()
        .buildUpon()
        .remove(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
        .remove(Player.COMMAND_SEEK_TO_DEFAULT_POSITION)
        .remove(Player.COMMAND_SEEK_TO_MEDIA_ITEM)
        .remove(Player.COMMAND_SEEK_TO_NEXT)
        .remove(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
        .remove(Player.COMMAND_SEEK_TO_PREVIOUS)
        .remove(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
        .build()
}
