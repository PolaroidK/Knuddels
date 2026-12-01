package de.solvex.radiomischwerk.model

import kotlinx.coroutines.flow.StateFlow

/** Gemeinsam geschaltete Gestaltung von Homepage und Android (appearanceSettings/current). */
enum class SeasonalAppearance {
    STANDARD,
    CHRISTMAS;

    /** Gespeicherter und übertragener Wert; bleibt für vorhandene Daten und Caches unverändert. */
    val wireValue: String get() = when (this) {
        STANDARD -> "standard"
        CHRISTMAS -> "christmas"
    }

    companion object {
        /** Nur „christmas“ schaltet die Weihnachtsgestaltung ein; alles andere ist Standard. */
        fun fromWire(value: Any?): SeasonalAppearance = if (value == CHRISTMAS.wireValue) CHRISTMAS else STANDARD
    }
}

/** Bestätigter Gestaltungszustand; lauscht nur, solange die App im Vordergrund ist. */
interface SeasonalAppearanceRepository {
    val appearance: StateFlow<SeasonalAppearance>
    fun setForeground(foreground: Boolean)
}

interface SeasonalAppearanceDependencies {
    val seasonalAppearanceRepository: SeasonalAppearanceRepository
}
