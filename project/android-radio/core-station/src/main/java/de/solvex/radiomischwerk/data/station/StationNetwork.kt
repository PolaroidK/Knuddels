package de.solvex.radiomischwerk.data.station

import android.content.Context
import android.net.http.HttpEngine
import android.os.Build
import androidx.annotation.RequiresApi
import java.net.HttpURLConnection
import java.net.URL

/** Gemeinsame Transportressourcen für Senderdaten und Audio, ohne Inhalts- oder Audiocache. */
object StationNetwork {
    fun openConnection(context: Context, url: URL): HttpURLConnection {
        val connection = if (Build.VERSION.SDK_INT >= 34) {
            httpEngine(context)?.openConnection(url) ?: url.openConnection()
        } else url.openConnection()
        return connection as HttpURLConnection
    }

    @RequiresApi(34)
    fun httpEngine(context: Context): HttpEngine? = try {
        PlatformHttp.get(context.applicationContext)
    } catch (_: UnsupportedOperationException) {
        null
    } catch (_: IllegalStateException) {
        null
    } catch (_: LinkageError) {
        null
    }

    @RequiresApi(34)
    private object PlatformHttp {
        private var engine: HttpEngine? = null
        @Synchronized fun get(context: Context): HttpEngine = engine ?: HttpEngine.Builder(context)
            .setEnableHttpCache(HttpEngine.Builder.HTTP_CACHE_DISABLED, 0L)
            .build().also { engine = it }
    }
}
