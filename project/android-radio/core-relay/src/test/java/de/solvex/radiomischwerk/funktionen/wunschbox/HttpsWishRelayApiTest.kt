package de.solvex.radiomischwerk.funktionen.wunschbox

import de.solvex.radiomischwerk.data.relay.*
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishSubmission
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class HttpsWishRelayApiTest {
    @Test fun statusAndWishResponsesFollowTheRelayContract() = runBlocking {
        val connection = StubConnection(
            URL("https://relay.example/v1/status"), 200,
            """{"wishboxOpen":true,"onAir":true,"moderatorNick":"DJ","topic":null,"updatedAt":100,"serverTime":110}""",
        )
        val api = HttpsWishRelayApi("https://relay.example") { connection }
        val status = api.getStatus()
        assertTrue(status.wishboxOpen)
        assertEquals("DJ", status.moderatorNick)
        assertEquals(100L, status.updatedAtEpochMillis)

        val post = StubConnection(URL("https://relay.example/v1/wishes"), 202, """{"accepted":true,"message":"Angenommen."}""")
        val receipt = HttpsWishRelayApi("https://relay.example", connectionFactory = { post })
            .submitWish(WishSubmission("wish_123", "a-ha – Take On Me", null))
        assertTrue(receipt.accepted)
        assertEquals("wish_123", receipt.submissionId)
        assertEquals("POST", post.requestMethod)
        assertTrue(post.output.toString(Charsets.UTF_8.name()).contains("\"submissionId\":\"wish_123\""))

        val get = StubConnection(URL("https://relay.example/v1/wishes/wish_123"), 200, """{"state":"queued","position":2}""")
        val wishStatus = HttpsWishRelayApi("https://relay.example", connectionFactory = { get }).getWishStatus("wish_123")
        assertEquals(WishState.QUEUED, wishStatus.state)
        assertEquals(2, wishStatus.position)
    }

    @Test fun mapsClosedInvalidAndRateLimitedResponses() = runBlocking {
        listOf(
            Triple(409, WishRelayException.Code.CLOSED, null),
            Triple(422, WishRelayException.Code.INVALID, null),
            Triple(429, WishRelayException.Code.RATE_LIMITED, 45L),
        ).forEach { (httpCode, expected, retryAfter) ->
            val connection = StubConnection(
                URL("https://relay.example/v1/wishes"), httpCode,
                """{"message":"Ablehnung"}""", retryAfter?.toString(),
            )
            val api = HttpsWishRelayApi("https://relay.example", connectionFactory = { connection })
            try {
                api.submitWish(WishSubmission("wish_456", "Titel", null))
                throw AssertionError("HTTP $httpCode should fail")
            } catch (error: WishRelayException) {
                assertEquals(expected, error.code)
                assertEquals(retryAfter, error.retryAfterSeconds)
            }
        }
    }

    @Test fun requiresHttpsAndRejectsInvalidSubmissionIds() = runBlocking {
        try {
            HttpsWishRelayApi("http://relay.example")
            throw AssertionError("HTTP must not be accepted")
        } catch (_: IllegalArgumentException) {
            // Expected: relay endpoints must use HTTPS.
        }
        val api = HttpsWishRelayApi("https://relay.example") { error("A request must not be made") }
        try {
            api.getWishStatus("bad/id")
            throw AssertionError("Path segments must be validated")
        } catch (_: IllegalArgumentException) {
            // Expected: submission IDs are safe single path segments.
        }
    }

    private class StubConnection(
        url: URL,
        private val code: Int,
        private val body: String,
        private val retryAfter: String? = null,
    ) : HttpURLConnection(url) {
        val output = ByteArrayOutputStream()
        override fun disconnect() = Unit
        override fun usingProxy() = false
        override fun connect() = Unit
        override fun getResponseCode() = code
        override fun getInputStream() = ByteArrayInputStream(body.toByteArray(Charsets.UTF_8))
        override fun getErrorStream() = if (code in 200..299) null else ByteArrayInputStream(body.toByteArray(Charsets.UTF_8))
        override fun getOutputStream() = output
        override fun getHeaderField(name: String): String? = if (name.equals("Retry-After", true)) retryAfter else null
    }
}
