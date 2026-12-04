package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import de.solvex.radiomischwerk.design.rememberRadioMotionAllowed
import kotlin.math.PI
import kotlin.math.roundToInt
import kotlin.math.sin

private data class SnowFlake(
    val depth: Int,
    val startX: Float,
    val startY: Float,
    val radius: Float,
    val opacity: Float,
    val drift: Float,
    val phase: Float,
    val swayCycles: Int,
    val fallCycles: Int,
)

/**
 * Nur die Hintergrundebene wird pro Bild gezeichnet. Texte und Bedienelemente liegen darüber.
 * Ohne Profil fällt der Seitenschnee; der Player nutzt sein eigenes Profil (playerSnow).
 */
@Composable
internal fun ChristmasSnowfall(
    modifier: Modifier,
    moving: Boolean = rememberRadioMotionAllowed(),
    profile: ChristmasSnowProfile? = null,
    tag: String = "christmas-snowfall",
) {
    val snow = profile ?: rememberChristmasScene().snow
    val progress = if (moving) {
        rememberInfiniteTransition(label = "Schneefall").animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(tween(snow.cycleSeconds * 1000, easing = LinearEasing)),
            label = "Fallzeit",
        )
    } else rememberUpdatedState(0f)

    Box(modifier.testTag(tag).graphicsLayer().drawWithCache {
        val margin = 24 * density
        val pathWidth = size.width + 2 * margin
        val pathHeight = size.height + 2 * margin
        val area = size.width * size.height / (density * density)
        // Die Android-Ansicht erhält dichteren Schnee; das gemeinsame Webprofil bleibt unverändert.
        val baseCount = (area * snow.rate).roundToInt().coerceIn(snow.min, snow.max)
        val flakes = createSnowFlakes((baseCount * 2.2f).roundToInt(), pathHeight / density, snow)
        val brushes = List(3) { depth ->
            Brush.radialGradient(
                0f to Color(0xFFF5F8FF),
                (if (depth == 2) .28f else .46f) to Color(0xB8EAF2FF),
                1f to Color(0x00B8D1FF),
                center = Offset.Zero,
                radius = 1f,
            )
        }
        onDrawBehind {
            val time = progress.value
            val wave = (2 * PI * time).toFloat()
            val sharedWind = sin(wave * 3) * 11 * density
            for (flake in flakes) {
                if (!moving && flake.depth == 2) break
                val wind = sharedWind + sin(wave * flake.swayCycles + flake.phase) * flake.drift * density
                val x = (pathWidth + flake.startX * pathWidth + wind) % pathWidth - margin
                val y = (flake.startY + time * flake.fallCycles) % 1 * pathHeight - margin
                val radius = flake.radius * density * 1.35f
                withTransform({ translate(x, y); scale(radius, radius, pivot = Offset.Zero) }) {
                    drawCircle(brushes[flake.depth], radius = 1f, center = Offset.Zero,
                        alpha = (flake.opacity * 1.7f * if (moving) 1f else .65f).coerceAtMost(1f))
                }
            }
        }
    })
}

private fun createSnowFlakes(count: Int, pathHeightDp: Float, profile: ChristmasSnowProfile): List<SnowFlake> {
    var seed = profile.seed.toUInt()
    fun random(): Float {
        seed = seed * 1664525u + 1013904223u
        return (seed.toDouble() / 4294967296.0).toFloat()
    }
    fun vary(value: Float) = value * (.72f + .56f * random())
    return List(count) { index ->
        val depth = when {
            index < count * (1 - profile.middle - profile.foreground) -> 0
            index < count * (1 - profile.foreground) -> 1
            else -> 2
        }
        SnowFlake(depth, random(), random(), vary(profile.widths[depth]), vary(profile.opacities[depth]),
            vary(5f * (depth + 1)), (random() * 2 * PI).toFloat(), (7 + 10 * random()).roundToInt(),
            (vary(profile.speeds[depth]) * profile.cycleSeconds / pathHeightDp).roundToInt().coerceAtLeast(1))
    }
}
