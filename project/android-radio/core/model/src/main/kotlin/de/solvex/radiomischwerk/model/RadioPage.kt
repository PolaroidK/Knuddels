package de.solvex.radiomischwerk.model

/**
 * Seiten der Smartphone-App. [key] ist der technische Schlüssel für Seitentexte
 * (editorialContent/{pageId}) und den gespeicherten Seitenzustand; er bleibt unverändert.
 */
enum class RadioPage(val key: String) {
    START("start"),
    SCHEDULE("sendeplan"),
    TEAM("team"),
    WISHBOX("wunschbox"),
    HISTORY("historie"),
    CHARTS("hoerercharts");

    companion object {
        fun fromKey(key: String): RadioPage? = entries.firstOrNull { it.key == key }
    }
}

/** Zugangsregeln der gesperrten Seiten, unabhängig von der Oberfläche prüfbar. */
object RadioPageAccess {
    /** Wunschbox nur bei frischem Öffnungsstatus, Charts nur bei sichtbaren Hörercharts. */
    fun isAvailable(page: RadioPage, wishboxOpen: Boolean, chartsVisible: Boolean): Boolean = when (page) {
        RadioPage.WISHBOX -> wishboxOpen
        RadioPage.CHARTS -> chartsVisible
        else -> true
    }

    /** Eine nicht mehr zugängliche Seite führt zur Startseite. */
    fun resolve(requested: RadioPage, wishboxOpen: Boolean, chartsVisible: Boolean): RadioPage =
        if (isAvailable(requested, wishboxOpen, chartsVisible)) requested else RadioPage.START

    /** Die Charts haben keinen eigenen Navigationsreiter; dort bleibt „Start“ markiert. */
    fun navigationSelection(page: RadioPage): RadioPage = if (page == RadioPage.CHARTS) RadioPage.START else page
}
