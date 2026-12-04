package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.BlurredEdgeTreatment
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioChristmasPalette
import de.solvex.radiomischwerk.design.RadioHaloMode
import de.solvex.radiomischwerk.design.radioWorkshopMaterial
import de.solvex.radiomischwerk.core.design.R as DesignR
import de.solvex.radiomischwerk.model.PlayerUiModel
import kotlin.math.roundToInt
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.BiasAlignment

internal val ChristmasGold = RadioChristmasPalette.action
internal val ChristmasCream = RadioChristmasPalette.text

@Composable
internal fun ChristmasPlayer(
    ui: PlayerUiModel,
    enabled: Boolean,
    mode: RadioHaloMode,
    shortLandscape: Boolean,
    onTransport: () -> Unit,
    onSetTimer: (Int?, Boolean) -> Unit,
    onInformation: () -> Unit,
    modifier: Modifier = Modifier,
) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val scene = rememberChristmasScene()
        val density = LocalDensity.current
        val narrow = maxWidth < 360.dp
        val wreathSize = if (narrow || shortLandscape) 56.dp else 64.dp
        val garlandWidth = (maxWidth * .18f).coerceIn(56.dp, 76.dp)
        val floorHeight = (maxWidth * .016f).coerceIn(14.dp, 24.dp)
        val timerStyle = TextStyle(fontFamily = OutfitFontFamily, fontSize = 14.sp)
        val measurer = rememberTextMeasurer()
        val timerLabel = stringResource(R.string.player_sleep_short)
        val timerWidth = with(density) {
            maxOf(measurer.measure(timerLabel, timerStyle).size.width, measurer.measure("60:00", timerStyle).size.width).toDp()
        } + if (density.fontScale > 1.3f) 8.dp else 24.dp
        Box(Modifier.fillMaxWidth().testTag("christmas-player")) {
            ChristmasFace(Modifier.matchParentSize(), scene, floorHeight, 10.dp)
            ChristmasLights(Modifier.matchParentSize(), scene, compact = true, garlandWidth = garlandWidth.value, mode = mode)
            Row(Modifier.fillMaxWidth().heightIn(min = 88.dp).padding(horizontal = 24.dp, vertical = 24.dp),
                horizontalArrangement = Arrangement.spacedBy(if (narrow) 8.dp else 12.dp),
                verticalAlignment = Alignment.CenterVertically) {
                ChristmasTransport(wreathSize, ui.wantsPlayback, mode != RadioHaloMode.OFF, enabled, onTransport)
                Box(Modifier.weight(1f).testTag("player-track-info")) {
                    CompactTrackInformation(ui, onClick = onInformation)
                }
                Box(Modifier.width(1.dp).height(48.dp).background(RadioChristmasPalette.line))
                Box(Modifier.width(timerWidth.coerceAtLeast(48.dp))) {
                    SleepTimerControl(ui.sleepTimer, christmas = true, onSetTimer = onSetTimer)
                }
            }
            ChristmasCorners(garlandWidth)
        }
    }
}

/**
 * Player-Fläche: breit die genietete Metalltafel als 9-Slice (Nieten unverzerrt), kompakt ein nietenfreier
 * Tafelausschnitt mit Goldrand. Darin Schneefall und die Schneeschicht, die auf der Innenkante des Rands liegt.
 */
@Composable
private fun ChristmasFace(modifier: Modifier, scene: ChristmasScene, floorHeight: Dp, plateRim: Dp?) {
    val shape = RoundedCornerShape(ChristmasDeckRadius.dp)
    val snow = ImageBitmap.imageResource(DesignR.drawable.xmas_snow)
    val plate = ImageBitmap.imageResource(R.drawable.xmas_tafel)
    val crop = ImageBitmap.imageResource(R.drawable.xmas_tafel_kompakt)
    val floorInset = plateRim?.times(.2f) ?: 0.dp
    val surface = if (plateRim != null) {
        modifier.drawWithCache {
            val rim = plateRim.toPx()
            onDrawBehind { drawNineSlice(plate, 44, rim) }
        }
    } else {
        modifier.clip(shape).drawWithCache {
            onDrawBehind {
                drawRect(Color(0xFF141210))
                // Ausschnitt füllt die Fläche wie background-size: cover.
                val scale = maxOf(size.width / crop.width, size.height / crop.height)
                val w = (size.width / scale).roundToInt()
                val h = (size.height / scale).roundToInt()
                drawImage(crop, srcOffset = IntOffset((crop.width - w) / 2, (crop.height - h) / 2), srcSize = IntSize(w, h),
                    dstSize = IntSize(size.width.roundToInt(), size.height.roundToInt()), filterQuality = FilterQuality.Medium)
            }
        }.border(1.dp, Color(0xFF81613D), shape)
    }
    Box(surface.clip(if (plateRim != null) RectangleShape else shape)) {
        ChristmasSnowfall(Modifier.matchParentSize(), profile = scene.playerSnow, tag = "christmas-player-snow")
        // Die untersten 24 % des Schneebilds sind Schattenauslauf; die sichtbare Kante liegt auf dem Rand.
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(horizontal = floorInset)
            .offset(y = floorHeight * .24f - floorInset).height(floorHeight).testTag("christmas-player-floor").drawWithCache {
                val brush = ShaderBrush(ImageShader(snow, TileMode.Repeated, TileMode.Clamp))
                val scale = size.height / snow.height
                onDrawBehind {
                    withTransform({ scale(scale, scale, pivot = Offset.Zero) }) {
                        drawRect(brush, size = Size(size.width / scale, snow.height.toFloat()))
                    }
                }
            })
    }
}

/** 9-Slice wie CSS border-image: Ecken unverzerrt, Ränder und Mitte gestreckt. */
private fun DrawScope.drawNineSlice(image: ImageBitmap, slice: Int, rim: Float) {
    val xs = listOf(0, slice, image.width - slice, image.width)
    val ys = listOf(0, slice, image.height - slice, image.height)
    val dx = listOf(0f, rim, size.width - rim, size.width)
    val dy = listOf(0f, rim, size.height - rim, size.height)
    for (row in 0..2) for (col in 0..2) {
        val dstW = (dx[col + 1] - dx[col]).roundToInt()
        val dstH = (dy[row + 1] - dy[row]).roundToInt()
        if (dstW <= 0 || dstH <= 0) continue
        drawImage(image, srcOffset = IntOffset(xs[col], ys[row]), srcSize = IntSize(xs[col + 1] - xs[col], ys[row + 1] - ys[row]),
            dstOffset = IntOffset(dx[col].roundToInt(), dy[row].roundToInt()), dstSize = IntSize(dstW, dstH),
            filterQuality = FilterQuality.Medium)
    }
}

/** Eckgirlanden oben (rechts gespiegelt) mit Samtschleife, unten eigene Zweige links und rechts. */
@Composable
private fun BoxScope.ChristmasCorners(garlandWidth: Dp) {
    val garland = painterResource(R.drawable.xmas_eckgirlande)
    val bow = painterResource(R.drawable.xmas_schleife)
    for (right in listOf(false, true)) {
        Image(garland, null, Modifier.align(if (right) Alignment.TopEnd else Alignment.TopStart)
            .width(garlandWidth).aspectRatio(GarlandAspect)
            // Nur die Zeichnung spiegeln; Lage und Grenzen des Elements bleiben in der Ecke.
            .drawWithContent { scale(if (right) -1f else 1f, 1f) { this@drawWithContent.drawContent() } }
            .testTag(if (right) "christmas-garland-right" else "christmas-garland-left"), contentScale = ContentScale.Fit)
        Image(painterResource(if (right) R.drawable.xmas_zweig_unten_rechts else R.drawable.xmas_zweig_unten_links), null,
            Modifier.align(if (right) Alignment.BottomEnd else Alignment.BottomStart)
                .width(garlandWidth * .64f).aspectRatio(817f / 472f)
                .testTag(if (right) "christmas-sprig-right" else "christmas-sprig-left"), contentScale = ContentScale.Fit)
        Image(bow, null, Modifier.align(if (right) Alignment.TopEnd else Alignment.TopStart)
            .offset(x = garlandWidth * if (right) -.24f else .24f)
            .width(garlandWidth * .3f).aspectRatio(1f)
            .testTag(if (right) "christmas-bow-right" else "christmas-bow-left"), contentScale = ContentScale.Fit)
    }
}

@Composable
private fun ChristmasTransport(wreathSize: Dp, playing: Boolean, lit: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val label = stringResource(if (playing) R.string.player_stop else R.string.player_play)
    val wreath = painterResource(R.drawable.xmas_kranz_schmal)
    val icon = painterResource(if (playing) de.solvex.radiomischwerk.core.design.R.drawable.ic_player_pause
        else de.solvex.radiomischwerk.core.design.R.drawable.ic_player_play)
    Box(Modifier.size(wreathSize).testTag("player-vinyl-disc"), contentAlignment = Alignment.Center) {
        Image(wreath, null, Modifier.matchParentSize().testTag("christmas-play-wreath"))
        Surface(onClick = onClick, enabled = enabled, shape = CircleShape, color = Color.Transparent,
            modifier = Modifier.size(wreathSize).testTag("player-transport")
                .semantics { contentDescription = label }) {
            Box(contentAlignment = Alignment.Center) {
                val tint = if (enabled) Color(0xFFFFE8B1) else Color(0xFFA88D64)
                val iconSize = (wreathSize * .4f).coerceAtLeast(24.dp)
                if (enabled && lit) Image(icon, null, Modifier.size(iconSize).blur(3.dp, BlurredEdgeTreatment.Unbounded).alpha(.85f),
                    colorFilter = ColorFilter.tint(ChristmasGold))
                Image(icon, null, Modifier.size(iconSize), colorFilter = ColorFilter.tint(tint))
            }
        }
    }
}
