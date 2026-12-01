package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.Rect
import de.solvex.radiomischwerk.design.radioWorkshopMaterial
import de.solvex.radiomischwerk.design.RadioWorkshopLine
import de.solvex.radiomischwerk.design.drawRadioWorkshopLights
import de.solvex.radiomischwerk.design.radioWorkshopLines
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.graphics.shadow.ShadowContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.RadioHalo
import de.solvex.radiomischwerk.design.RadioHaloMode
import de.solvex.radiomischwerk.design.RadioHaloLayer

internal val VinylCenterInCard = androidx.compose.ui.semantics.SemanticsPropertyKey<Offset>("VinylCenterInCard")
internal val WorkshopLinesInCard = androidx.compose.ui.semantics.SemanticsPropertyKey<List<RadioWorkshopLine>>("WorkshopLinesInCard")
internal val LocalPlayerVinylAnchor = androidx.compose.runtime.staticCompositionLocalOf<PlayerVinylAnchor?> { null }

/** Gemessene Bedien- und Textflächen halten die Werkhallenreflexe aus dem Inhalt heraus. */
internal class PlayerVinylAnchor {
    var frame: androidx.compose.ui.layout.LayoutCoordinates? = null
    var disc: androidx.compose.ui.layout.LayoutCoordinates? = null
    var center: Offset? by mutableStateOf(null)
        private set
    var size: Size by mutableStateOf(Size.Zero)
        private set
    private val obstacles = mutableMapOf<String, androidx.compose.ui.layout.LayoutCoordinates>()
    private val textWidths = mutableMapOf<String, Float>()
    val occupied = androidx.compose.runtime.mutableStateMapOf<String, Rect>()
    fun reserve(name: String, coordinates: androidx.compose.ui.layout.LayoutCoordinates) {
        obstacles[name] = coordinates; update()
    }
    fun remove(name: String) { obstacles.remove(name); textWidths.remove(name); occupied.remove(name) }
    fun textWidth(name: String, width: Float) { textWidths[name] = width; update() }
    fun update() {
        val parent = frame?.takeIf { it.isAttached } ?: return
        size = Size(parent.size.width.toFloat(), parent.size.height.toFloat())
        disc?.takeIf { it.isAttached }?.let { child ->
            center = parent.localPositionOf(child, Offset(child.size.width / 2f, child.size.height / 2f))
            val start = parent.localPositionOf(child, Offset.Zero)
            occupied["disc"] = Rect(start, Size(child.size.width.toFloat(), child.size.height.toFloat()))
        }
        obstacles.forEach { (name, child) ->
            if (child.isAttached) {
                val start = parent.localPositionOf(child, Offset.Zero)
                val width = (textWidths[name] ?: child.size.width.toFloat()).coerceAtMost(child.size.width.toFloat())
                occupied[name] = Rect(start, Size(width, child.size.height.toFloat()))
            }
        }
    }
}

@Composable
internal fun rememberPlayerHaloMode(playing: Boolean): RadioHaloMode =
    RadioHalo.mode(playing, de.solvex.radiomischwerk.design.rememberRadioMotionAllowed(), false)

@Composable
internal fun PlayerCard(mode: RadioHaloMode, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val palette = LocalRadioPalette.current
    val anchor = remember { PlayerVinylAnchor() }
    BoxWithConstraints(modifier) {
        val cornerRadius = if (maxWidth < 700.dp) RadioHalo.compactCornerRadius else RadioHalo.wideCornerRadius
        val shape = remember(cornerRadius) { RoundedCornerShape(cornerRadius.dp) }
        val density = LocalDensity.current.density
        val workshopLines = remember(anchor, density, cornerRadius) { derivedStateOf {
            radioWorkshopLines(anchor.size, anchor.occupied.values.toList(), density, cornerRadius)
        } }
        val shadows = remember { ShadowContext() }
        DisposableEffect(shadows, mode) {
            onDispose { shadows.clearCache() }
        }
        // Der Animationswert wird ausschließlich in den Zeichen-Lambdas gelesen.
        val progress = if (mode == RadioHaloMode.ANIMATED) {
            rememberInfiniteTransition(label = "player-halo").animateFloat(
                initialValue = 0f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(tween(RadioHalo.playerCycleMillis, easing = LinearEasing), RepeatMode.Restart),
                label = "halo-colour-cycle",
            )
        } else rememberUpdatedState(0f)
        val shimmerAnimated = rememberPlayerHaloMode(true) == RadioHaloMode.ANIMATED
        val shimmer = if (shimmerAnimated) rememberInfiniteTransition(label = "workshop-reflections").animateFloat(
            initialValue = 0f, targetValue = 1f,
            animationSpec = infiniteRepeatable(tween(18_000, easing = LinearEasing), RepeatMode.Restart),
            label = "workshop-rise",
        ) else rememberUpdatedState(.25f)
        val colours = remember(mode, progress) {
            derivedStateOf { if (mode == RadioHaloMode.STATIC) RadioHalo.iceBlue else RadioHalo.colorsAt(progress.value) }
        }
        var frame: Modifier = Modifier
        if (mode != RadioHaloMode.OFF) {
            frame = frame
                .radioGlowShadow(shape, RadioHalo.far, shadows) { colours.value.far }
                .radioGlowShadow(shape, RadioHalo.medium, shadows) { colours.value.medium }
                .radioGlowShadow(shape, RadioHalo.near, shadows) { colours.value.near }
                .radioGlowShadow(shape, RadioHalo.core, shadows) { colours.value.core }
                .radioGlowShadow(shape, RadioHalo.playerEdge, shadows) { colours.value.edge }
        }
        frame = frame.drawWithContent {
            drawContent()
            if (mode != RadioHaloMode.OFF) {
                val outside = (RadioHalo.far.radius + RadioHalo.far.spread).dp.toPx()
                // Der Glow läuft in die schwarze App-Fläche aus.
                drawRect(
                    brush = Brush.verticalGradient(
                        colors = listOf(palette.canvas.copy(alpha = 0f), palette.canvas),
                        startY = size.height,
                        endY = size.height + 40.dp.toPx(),
                    ),
                    topLeft = Offset(-outside, size.height),
                    size = Size(size.width + outside * 2, outside),
                )
            }
        }.background(palette.surface, shape)
        Box(
            frame
                .onGloballyPositioned { anchor.frame = it; anchor.update() }
                .semantics {
                    anchor.center?.let { this[VinylCenterInCard] = it }
                    this[WorkshopLinesInCard] = workshopLines.value
                }
                .testTag(if (mode == RadioHaloMode.OFF) "player-card" else "player-halo")
                .clip(shape)
                .then(if (mode == RadioHaloMode.OFF) Modifier else
                    Modifier.radioGlowShadow(shape, RadioHalo.inner, shadows, inner = true) { colours.value.inner })
                .radioWorkshopMaterial()
                .drawWithCache {
                    val lines = workshopLines.value
                    onDrawBehind { drawRadioWorkshopLights(lines, shimmer.value) }
                }
                .drawWithContent {
                    drawContent()
                    val stroke = 1.dp.toPx()
                    drawRoundRect(
                        color = if (mode == RadioHaloMode.OFF) palette.line else colours.value.edge,
                        topLeft = Offset(stroke / 2, stroke / 2),
                        size = Size(size.width - stroke, size.height - stroke),
                        cornerRadius = CornerRadius(cornerRadius.dp.toPx() - stroke / 2),
                        style = Stroke(stroke),
                    )
                },
        ) {
            Box(Modifier.padding(vertical = 6.dp)) {
                androidx.compose.runtime.CompositionLocalProvider(LocalPlayerVinylAnchor provides anchor) { content() }
            }
        }
    }
}

internal fun Modifier.radioGlowShadow(
    shape: Shape,
    layer: RadioHaloLayer,
    shadows: ShadowContext,
    inner: Boolean = false,
    colour: () -> Color,
) = drawWithCache {
    // Compose nimmt die Farbe in den Schatten-Cache-Schlüssel auf. Die Geometrie bleibt
    // deshalb weiß und konstant; erst beim Zeichnen wird sie eingefärbt. So entsteht
    // nicht für jede Animationsfarbe eine weitere native Schattenbitmap.
    val shadow = Shadow(radius = layer.radius.dp, color = Color.White, spread = layer.spread.dp)
    val painter = if (inner) shadows.createInnerShadowPainter(shape, shadow)
    else shadows.createDropShadowPainter(shape, shadow)
    onDrawWithContent {
        if (inner) drawContent()
        with(painter) {
            draw(size, colorFilter = ColorFilter.tint(colour().copy(alpha = layer.opacity)))
        }
        if (!inner) drawContent()
    }
}
