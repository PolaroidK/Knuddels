package de.solvex.radiomischwerk.design

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.ExperimentalTextApi
import de.solvex.radiomischwerk.core.design.R

data class RadioPalette(
    val canvas: Color = Color(0xFF000000),
    val playerBackdrop: Color = Color(0xFF141414),
    val surface: Color = Color(0xFF141414),
    val raised: Color = Color(0xFF1F1F1F),
    val input: Color = Color(0xFF101010),
    val line: Color = Color(0xFF2B2B2B),
    val text: Color = Color(0xFFF5F5F2),
    val muted: Color = Color(0xFFB4B4B0),
    val action: Color = Color(0xFFE6C77B),
    val actionHover: Color = Color(0xFFFFE2A1),
    val actionRing: Color = Color(0xFF6F6043),
    val ratingEdge: Color = Color(0xFFAD9360),
    val ratingOutline: Color = Color(0xFFBAA16E),
    val ratingTop: Color = Color(0xFF25231E),
    val ratingBottom: Color = Color(0xFF171817),
    val vinylEdge: Color = Color(0xFF827354),
    val warning: Color = Color(0xFFFF9A8F),
    val warningSurface: Color = Color(0xFF2A1613),
    val offlinePlay: Color = Color(0xFF555555),
    val offlineIcon: Color = Color(0xFFB4B4B0),
    val controlIcon: Color = Color(0xFF141414),
    val vinylCenter: Color = Color(0xFF171717),
)

val LocalRadioPalette = staticCompositionLocalOf { RadioPalette() }
val LocalRadioChristmas = staticCompositionLocalOf { false }

private val standardPalette = RadioPalette()
val RadioChristmasPalette = RadioPalette(
    canvas = Color(0xFF101010),
    playerBackdrop = Color(0xFF131313),
    surface = Color(0xFF131313),
    raised = Color(0xFF151515),
    input = Color(0xFF101010),
    line = Color(0xFF54412B),
    text = Color(0xFFFFF0D6),
    muted = Color(0xFFD8C8B4),
    action = Color(0xFFFFD37F),
    actionHover = Color(0xFFFADE9D),
    actionRing = Color(0xFF81613D),
    ratingEdge = Color(0xFF81613D),
    ratingOutline = Color(0xFFCB9241),
    ratingTop = Color(0xFF151515),
    ratingBottom = Color(0xFF101010),
)
private val christmasColorScheme = with(RadioChristmasPalette) {
    darkColorScheme(
        primary = action, onPrimary = canvas, primaryContainer = raised, onPrimaryContainer = text,
        secondary = actionHover, onSecondary = canvas, secondaryContainer = raised, onSecondaryContainer = text,
        tertiary = warning, onTertiary = canvas, tertiaryContainer = warningSurface, onTertiaryContainer = text,
        background = canvas, onBackground = text, surface = surface, onSurface = text,
        surfaceVariant = raised, onSurfaceVariant = muted, surfaceTint = action,
        surfaceContainerLowest = input, surfaceContainerLow = surface, surfaceContainer = raised,
        surfaceContainerHigh = raised, surfaceContainerHighest = raised,
        outline = actionRing, outlineVariant = line, error = warning,
    )
}

val OutfitFontFamily = radioFontFamily(R.font.outfit_variable)
val FrauncesFontFamily = radioFontFamily(R.font.fraunces_variable)

@OptIn(ExperimentalTextApi::class)
private fun radioFontFamily(resource: Int) = FontFamily(
    listOf(FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold, FontWeight.ExtraBold).map { weight ->
        Font(resource, weight = weight, variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)))
    },
)

@Composable
fun RadioMischWerkDesign(christmas: Boolean = false, content: @Composable () -> Unit) {
    val inheritedTextStyle = LocalTextStyle.current
    CompositionLocalProvider(
        LocalRadioPalette provides if (christmas) RadioChristmasPalette else standardPalette,
        LocalRadioChristmas provides christmas,
    ) {
        MaterialTheme(colorScheme = if (christmas) christmasColorScheme else MaterialTheme.colorScheme) {
            CompositionLocalProvider(LocalTextStyle provides inheritedTextStyle, content = content)
        }
    }
}
