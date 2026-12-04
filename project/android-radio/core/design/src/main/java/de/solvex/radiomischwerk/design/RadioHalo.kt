package de.solvex.radiomischwerk.design

import androidx.compose.ui.graphics.Color

enum class RadioHaloMode { OFF, ANIMATED, STATIC }

data class RadioHaloColors(
    val edge: Color,
    val core: Color,
    val near: Color,
    val medium: Color,
    val far: Color,
    val inner: Color,
)

data class RadioHaloLayer(val radius: Float, val spread: Float, val opacity: Float)

/** Gemeinsame RGB-Farben; Zwölf Farbstationen nach Knuddels 0.1.445; die Laufzeiten bleiben plattformspezifisch. */
object RadioHalo {
    const val cycleMillis = 48_000
    const val playerCycleMillis = 42_000
    const val compactCornerRadius = 21f
    const val wideCornerRadius = 27f
    // Die Wear-Oberfläche verwendet weiter ihre eigene gedämpfte Darstellung.
    const val strength = .32f
    val edge = RadioHaloLayer(0f, 1f, .44f)
    val playerEdge = RadioHaloLayer(0f, 1f, .43f)
    val core = RadioHaloLayer(11f, 1f, .76f)
    val near = RadioHaloLayer(27f, 4f, .53f)
    val medium = RadioHaloLayer(48f, 9f, .36f)
    val far = RadioHaloLayer(84f, 16f, .21f)
    val inner = RadioHaloLayer(21f, 0f, .075f)
    // Nah gebündelter Goldschein der glatten Metalltaste nach Build 445.
    val transportNear = RadioHaloLayer(10f, 5f + 2f, .45f)
    val transportFar = RadioHaloLayer(20f, 5f + 3f, .18f)

    val keyframes = listOf(
        colors(0xFFD2E6FF, 0xFF90BEFF, 0xFF5C96FF, 0xFF3E70EB, 0xFF2C5CCC),
        colors(0xFFDCE0FF, 0xFFA9A4FF, 0xFF7D6CFA, 0xFF5B4CE1, 0xFF4637BF),
        colors(0xFFEED8FF, 0xFFCA9CFF, 0xFFA570FA, 0xFF8C50DB, 0xFF693CBA),
        colors(0xFFFFD7F8, 0xFFF491E4, 0xFFE260CE, 0xFFC23EB1, 0xFF9E2B8F),
        colors(0xFFFFDAE5, 0xFFFF96B0, 0xFFFA648C, 0xFFDF456E, 0xFFB9345B),
        colors(0xFFFFE0D1, 0xFFFFB28F, 0xFFF9845A, 0xFFDD5F38, 0xFFB74725),
        colors(0xFFFFEECC, 0xFFFFD38D, 0xFFF9B150, 0xFFDE902A, 0xFFB66F1B),
        colors(0xFFF1F8CF, 0xFFD6EB8E, 0xFFAFD058, 0xFF8AAE34, 0xFF6C8C24),
        colors(0xFFD7FADF, 0xFF94E8AA, 0xFF58CC81, 0xFF34AB62, 0xFF238945),
        colors(0xFFD0FAEE, 0xFF8DEACF, 0xFF51D0B0, 0xFF2EAE91, 0xFF1E8B73),
        colors(0xFFD2F7FA, 0xFF8CE0EE, 0xFF50C2DB, 0xFF339FC2, 0xFF1F7B9F),
        colors(0xFFD6EFFF, 0xFF8ED2FF, 0xFF52ADF7, 0xFF3089DA, 0xFF206AB6),
    )
    val iceBlue = RadioHaloColors(
        Color(0xFFF0F4FA), Color(0xFFECF4FF), Color(0xFFCDE2F8), Color(0xFFA4C3E5), Color(0xFF6F96C4), Color(0xFFD3E3F4),
    )

    fun mode(playing: Boolean, animationsEnabled: Boolean, powerSave: Boolean): RadioHaloMode = when {
        !playing -> RadioHaloMode.OFF
        !animationsEnabled || powerSave -> RadioHaloMode.STATIC
        else -> RadioHaloMode.ANIMATED
    }

    fun colorsAt(progress: Float): RadioHaloColors {
        val wrapped = if (progress.isFinite()) ((progress % 1f) + 1f) % 1f else 0f
        val position = wrapped * keyframes.size
        val index = position.toInt().coerceAtMost(keyframes.lastIndex)
        val from = keyframes[index]
        val to = keyframes[(index + 1) % keyframes.size]
        val fraction = position - index
        fun mix(a: Color, b: Color) = Color(
            red = a.red + (b.red - a.red) * fraction,
            green = a.green + (b.green - a.green) * fraction,
            blue = a.blue + (b.blue - a.blue) * fraction,
        )
        return RadioHaloColors(
            mix(from.edge, to.edge), mix(from.core, to.core), mix(from.near, to.near),
            mix(from.medium, to.medium), mix(from.far, to.far), mix(from.inner, to.inner),
        )
    }

    private fun colors(edge: Long, core: Long, near: Long, medium: Long, far: Long) =
        RadioHaloColors(Color(edge), Color(core), Color(near), Color(medium), Color(far), Color(core))
}
