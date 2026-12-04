package de.solvex.radiomischwerk.data.relay

class WishRelayException(
    val code: Code,
    message: String,
    val retryAfterSeconds: Long? = null,
) : Exception(message) {
    enum class Code { CLOSED, INVALID, RATE_LIMITED, UNAVAILABLE, INVALID_RESPONSE }
}
