package de.solvex.radiomischwerk.data.relay

import de.solvex.radiomischwerk.model.WishReceipt
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishSubmission
import de.solvex.radiomischwerk.model.WishboxStatus
import de.solvex.radiomischwerk.model.RadioTicker
import de.solvex.radiomischwerk.model.TickerDirection
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import kotlinx.serialization.json.int
import kotlinx.serialization.json.put

class HttpsWishRelayApi(
    baseUrl: String,
    private val timeoutMillis: Int = 10_000,
    private val connectionFactory: (URL) -> HttpURLConnection = { it.openConnection() as HttpURLConnection },
) : WishRelayApi {
    private val baseUrl = baseUrl.trimEnd('/').also {
        require(it.startsWith("https://", ignoreCase = true)) { "Das Wunsch-Relay benötigt eine HTTPS-Adresse." }
    }
    private val json = Json { ignoreUnknownKeys = true }

    override suspend fun getStatus(): WishboxStatus = withContext(Dispatchers.IO) {
        val response = request("GET", "/v1/status")
        try {
            val obj = json.parseToJsonElement(response.body).jsonObject
            WishboxStatus(
                wishboxOpen = obj.boolean("wishboxOpen"),
                onAir = obj.boolean("onAir"),
                moderatorNick = obj.nullableString("moderatorNick"),
                topic = obj.nullableString("topic"),
                updatedAtEpochMillis = obj.requiredLong("updatedAt"),
                serverTimeEpochMillis = obj.requiredLong("serverTime"),
                ticker = obj["ticker"].asRadioTicker(),
            )
        } catch (error: Exception) {
            throw WishRelayException(WishRelayException.Code.INVALID_RESPONSE, "Die Relay-Antwort ist ungültig.")
        }
    }

    override suspend fun submitWish(submission: WishSubmission): WishReceipt = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("submissionId", submission.submissionId)
            put("text", submission.text)
            if (submission.displayName == null) put("displayName", JsonNull) else put("displayName", submission.displayName)
        }
        val response = request("POST", "/v1/wishes", payload)
        try {
            val obj = json.parseToJsonElement(response.body).jsonObject
            WishReceipt(
                accepted = obj.boolean("accepted"),
                message = obj.requiredString("message"),
                submissionId = submission.submissionId,
            )
        } catch (error: Exception) {
            throw WishRelayException(WishRelayException.Code.INVALID_RESPONSE, "Die Relay-Antwort ist ungültig.")
        }
    }

    override suspend fun getWishStatus(submissionId: String): WishStatus = withContext(Dispatchers.IO) {
        require(submissionId.matches(Regex("[A-Za-z0-9_-]{1,80}"))) { "Ungültige Wunsch-ID." }
        val response = request("GET", "/v1/wishes/$submissionId")
        try {
            val obj = json.parseToJsonElement(response.body).jsonObject
            val state = when (obj.requiredString("state")) {
                "pending" -> WishState.PENDING
                "received" -> WishState.RECEIVED
                "queued" -> WishState.QUEUED
                "preparing" -> WishState.PREPARING
                "playing" -> WishState.PLAYING
                "done" -> WishState.DONE
                "discarded" -> WishState.DISCARDED
                else -> throw IllegalArgumentException("unknown state")
            }
            WishStatus(state, obj["position"]?.let { if (it is JsonNull) null else it.jsonPrimitive.int })
        } catch (error: Exception) {
            throw WishRelayException(WishRelayException.Code.INVALID_RESPONSE, "Die Relay-Antwort ist ungültig.")
        }
    }

    private fun request(method: String, path: String, body: JsonObject? = null): Response {
        val connection = connectionFactory(URL(baseUrl + path)).apply {
            requestMethod = method
            connectTimeout = timeoutMillis
            readTimeout = timeoutMillis
            useCaches = false
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/json")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val responseBody = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val error = runCatching { json.parseToJsonElement(responseBody).jsonObject }.getOrNull()
                val message = error?.get("message")?.jsonPrimitive?.contentOrNull ?: "Die Wunschbox ist vorübergehend nicht erreichbar."
                val retryAfter = connection.getHeaderField("Retry-After")?.toLongOrNull()
                val typed = when (code) {
                    409 -> WishRelayException.Code.CLOSED
                    422 -> WishRelayException.Code.INVALID
                    429 -> WishRelayException.Code.RATE_LIMITED
                    else -> WishRelayException.Code.UNAVAILABLE
                }
                throw WishRelayException(typed, message, retryAfter)
            }
            return Response(responseBody)
        } catch (error: WishRelayException) {
            throw error
        } catch (error: Exception) {
            throw WishRelayException(WishRelayException.Code.UNAVAILABLE, "Die Wunschbox ist vorübergehend nicht erreichbar.")
        } finally {
            connection.disconnect()
        }
    }

    private fun JsonObject.boolean(key: String) = this[key]?.jsonPrimitive?.content?.toBooleanStrictOrNull()
        ?: throw IllegalArgumentException("missing boolean")
    private fun JsonObject.requiredString(key: String) = this[key]?.jsonPrimitive?.contentOrNull
        ?: throw IllegalArgumentException("missing string")
    private fun JsonObject.nullableString(key: String) = when (val value = this[key]) {
        null, JsonNull -> null
        else -> value.jsonPrimitive.contentOrNull ?: throw IllegalArgumentException("invalid string")
    }
    private fun JsonObject.requiredLong(key: String) = this[key]?.jsonPrimitive?.long
        ?: throw IllegalArgumentException("missing number")

    private data class Response(val body: String)
}

private fun kotlinx.serialization.json.JsonElement?.asRadioTicker(): RadioTicker? {
    val data = this as? JsonObject ?: return null
    if (runCatching { data["enabled"]?.jsonPrimitive?.booleanOrNull }.getOrNull() != true) return null
    val text = runCatching { data["text"]?.jsonPrimitive?.contentOrNull }.getOrNull()
        ?.trim()?.takeIf(String::isNotEmpty) ?: return null
    if (text.length > 300) return null
    val speed = runCatching { data["speed"]?.jsonPrimitive?.intOrNull }.getOrNull()
        ?.takeIf { it == 32 || it == 48 || it == 72 } ?: return null
    val direction = when (runCatching { data["direction"]?.jsonPrimitive?.contentOrNull }.getOrNull()) {
        "left" -> TickerDirection.LEFT
        "right" -> TickerDirection.RIGHT
        else -> return null
    }
    return RadioTicker(text = text, speed = speed, direction = direction)
}
