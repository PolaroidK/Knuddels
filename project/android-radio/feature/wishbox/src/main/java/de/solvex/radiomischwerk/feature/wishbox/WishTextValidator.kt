package de.solvex.radiomischwerk.feature.wishbox

import java.net.URLDecoder

object WishTextValidator {
    private val schemeOrService = Regex("[a-z][a-z0-9+.-]*://|(?:^|[\\s(<])//|(?:^|[\\s(<])(?:www\\.|spotify:|mailto:|magnet:|javascript:|data:)")
    private val domain = Regex("(^|[\\s(<\\[\\\"'|])(?:[a-z0-9\\u00c0-\\u024f-]+\\.)*[a-z0-9\\u00c0-\\u024f][a-z0-9\\u00c0-\\u024f-]+\\.(?:[a-z\\u00c0-\\u024f]{2,63}|xn--[a-z0-9-]+)(?=$|[/:?#\\s)>\\]\\\"',;!])")
    private val shortDomainOrIpv4 = Regex("(^|[\\s(<])(?:x\\.com|t\\.co|(?:[0-9]{1,3}\\.){3}[0-9]{1,3})(?=$|[/:?#\\s)>])")

    fun containsLink(value: String): Boolean {
        var candidate = value.replace(Regex("[\\u200B-\\u200D\\u2060\\uFEFF]"), "")
            .replace(Regex("[\\u3002\\uFF0E\\uFF61]"), ".")
        candidate = runCatching {
            URLDecoder.decode(candidate.replace("+", "%2B"), Charsets.UTF_8.name())
        }.getOrDefault(candidate).lowercase()
        return schemeOrService.containsMatchIn(candidate) || domain.containsMatchIn(candidate) ||
            shortDomainOrIpv4.containsMatchIn(candidate)
    }
}
