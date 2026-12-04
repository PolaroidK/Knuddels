package de.solvex.radiomischwerk.feature.playback

import android.content.Context
import android.os.Build
import android.os.ext.SdkExtensions
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.HttpDataSource
import androidx.media3.datasource.HttpEngineDataSource
import androidx.media3.datasource.TransferListener
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import java.util.concurrent.Executors
import de.solvex.radiomischwerk.data.station.StationNetwork

/** Direkter HTTPS-Stream ohne Mediencache; lokale Quellen bleiben für isolierte Prüfungen nutzbar. */
@UnstableApi
internal object PlaybackMediaSources {
    fun create(context: Context, report: (PlaybackMilestone) -> Unit): DefaultMediaSourceFactory {
        val engine = if (Build.VERSION.SDK_INT >= 34) StationNetwork.httpEngine(context) else null
        val http = if (Build.VERSION.SDK_INT >= 34 &&
            SdkExtensions.getExtensionVersion(Build.VERSION_CODES.S) >= 7 && engine != null)
            HttpEngineDataSource.Factory(engine, callbacks).setHandleSetCookieRequests(false)
            else DefaultHttpDataSource.Factory()
        val data = DefaultDataSource.Factory(context, http).setTransferListener(object : TransferListener {
            override fun onTransferInitializing(source: DataSource, dataSpec: DataSpec, isNetwork: Boolean) {
                if (isNetwork) {
                    report(if (engine != null) PlaybackMilestone.NETWORK_PLATFORM else PlaybackMilestone.NETWORK_DEFAULT)
                    report(PlaybackMilestone.HTTP_CONNECTING)
                }
            }
            override fun onTransferStart(source: DataSource, dataSpec: DataSpec, isNetwork: Boolean) {
                if (isNetwork) report(PlaybackMilestone.HTTP_READY)
            }
            override fun onBytesTransferred(source: DataSource, dataSpec: DataSpec, isNetwork: Boolean, bytesTransferred: Int) {
                if (isNetwork) report(PlaybackMilestone.AUDIO_BYTES)
            }
            override fun onTransferEnd(source: DataSource, dataSpec: DataSpec, isNetwork: Boolean) {
                if (isNetwork) report(PlaybackMilestone.HTTP_CLOSED)
            }
        })
        return DefaultMediaSourceFactory(data)
    }

    private val callbacks = Executors.newFixedThreadPool(2)
}
