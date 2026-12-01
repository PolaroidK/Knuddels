package de.solvex.radiomischwerk.data.station

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

internal fun interface TextHttpClient {
    suspend fun get(url: String): String
}

internal class UrlConnectionTextHttpClient(
    private val connectionFactory: (URL) -> HttpURLConnection = { it.openConnection() as HttpURLConnection },
) : TextHttpClient {
    override suspend fun get(url: String): String = withTimeout(StationEndpoints.requestTimeoutMillis.toLong()) {
        withContext(Dispatchers.IO) {
        val connection = connectionFactory(URL(url)).apply {
            requestMethod = "GET"
            connectTimeout = StationEndpoints.requestTimeoutMillis
            readTimeout = StationEndpoints.requestTimeoutMillis
            instanceFollowRedirects = false
            useCaches = false
            setRequestProperty("Accept", "application/json, text/plain;q=0.9")
            setRequestProperty("Cache-Control", "no-cache, no-store")
            setRequestProperty("Pragma", "no-cache")
            setRequestProperty("Cookie", "")
            setRequestProperty("Cookie2", "")
        }
        try {
            val code = connection.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            val declaredLength = connection.contentLengthLong
            if (declaredLength > maxResponseBytes) throw IllegalStateException("Antwort ist zu groß")
            val output = ByteArrayOutputStream()
            connection.inputStream.use { input ->
                val buffer = ByteArray(8_192)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    if (output.size() + count > maxResponseBytes) {
                        throw IllegalStateException("Antwort ist zu groß")
                    }
                    output.write(buffer, 0, count)
                }
            }
            output.toString(StandardCharsets.UTF_8.name())
        } finally {
            connection.disconnect()
        }
        }
    }

    private companion object {
        const val maxResponseBytes = 1_048_576
    }
}
