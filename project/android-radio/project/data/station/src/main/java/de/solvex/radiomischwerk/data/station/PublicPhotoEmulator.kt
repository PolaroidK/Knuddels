package de.solvex.radiomischwerk.data.station

import java.net.URI

/** Expliziter lokaler Storage-Prüfweg, ausschließlich mit einem Demo-Firebase-Projekt. */
internal class PublicPhotoEmulator(projectId: String, origin: String) {
    private val device = URI(origin)
    private val bucket = "$projectId.appspot.com"
    init {
        require(projectId.startsWith("demo-") && device.scheme == "http" && device.host in setOf("10.0.2.2", "127.0.0.1", "localhost") &&
            device.port in 1..65535 && device.userInfo == null && device.rawPath.orEmpty().isEmpty() && device.rawQuery == null && device.rawFragment == null)
    }
    fun photo(value: String): String? = try {
        val source = URI(value)
        if (source.scheme != "http" || source.host !in setOf("127.0.0.1", "10.0.2.2", "localhost") || source.port != device.port ||
            source.userInfo != null || source.rawFragment != null ||
            !source.rawPath.startsWith("/v0/b/$bucket/o/team-profiles%2F") ||
            source.rawQuery?.split('&')?.contains("alt=media") != true ||
            source.rawQuery?.split('&')?.any { it.matches(Regex("token=[a-fA-F0-9-]{36}")) } != true) null
        else "$device${source.rawPath}?${source.rawQuery}"
    } catch (_: Exception) { null }
}
