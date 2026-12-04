package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalDensity
import kotlinx.coroutines.launch
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.BlurredEdgeTreatment
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.shadow.ShadowContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.testTag
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioHalo
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishboxStatus

/** Kompakter horizontaler Player: Vinyl mit Wiedergabetaste, Lauftext und Schlaftimer. */
@Composable
internal fun RadioPlayerDeck(
    ui: PlayerUiModel,
    topic: String,
    moderationLine: String,
    broadcastStatus: WishboxStatus?,
    wishStatus: WishStatus?,
    wishText: String?,
    playEnabled: Boolean,
    shortLandscape: Boolean,
    feedback: @Composable () -> Unit,
    onTogglePlayback: () -> Unit,
    onSetSleepTimer: (Int?, Boolean) -> Unit,
) {
    val palette = LocalRadioPalette.current
    val vinylAnchor = LocalPlayerVinylAnchor.current
    var informationOpen by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val narrow = maxWidth < 360.dp
        val discSize = if (narrow || shortLandscape) 56.dp else 64.dp
        val density = LocalDensity.current
        val textMeasurer = androidx.compose.ui.text.rememberTextMeasurer()
        val timerStyle = androidx.compose.ui.text.TextStyle(fontFamily = OutfitFontFamily, fontSize = 14.sp)
        val timerWidth = with(density) {
            maxOf(textMeasurer.measure("60:00", timerStyle).size.width,
                textMeasurer.measure(stringResource(R.string.player_sleep_short), timerStyle).size.width).toDp()
        } + if (density.fontScale > 1.3f) 8.dp else 24.dp
        Column(Modifier.fillMaxWidth()) {
            Row(Modifier.fillMaxWidth().heightIn(min = 88.dp)
                .padding(horizontal = if (narrow) 10.dp else 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(if (narrow) 8.dp else 12.dp),
                verticalAlignment = Alignment.CenterVertically) {
                VinylDisc(Modifier.size(discSize).testTag("player-vinyl-disc").onGloballyPositioned { coordinates ->
                    vinylAnchor?.let { it.disc = coordinates; it.update() }
                }, enabled = playEnabled, playing = ui.wantsPlayback,
                    glowing = ui.displayStatus == PlayerDisplayStatus.LIVE, buttonSize = discSize - 8.dp,
                    onClick = onTogglePlayback)
                Box(Modifier.weight(1f).testTag("player-track-info")) {
                    CompactTrackInformation(ui, onClick = { informationOpen = true })
                }
                Box(Modifier.width(1.dp).height(48.dp).background(palette.line))
                Box(Modifier.width(timerWidth.coerceAtLeast(48.dp)).onGloballyPositioned { vinylAnchor?.reserve("timer", it) }) {
                    SleepTimerControl(ui.sleepTimer, onSetTimer = onSetSleepTimer)
                }
            }
            PlayerWishSummary(wishStatus, wishText)
            if (shortLandscape) feedback()
        }
    }
    if (informationOpen) CompactPlayerInformation(ui, topic, moderationLine, onDismiss = { informationOpen = false })
}

@Composable
private fun VinylDisc(
    modifier: Modifier,
    enabled: Boolean,
    playing: Boolean,
    glowing: Boolean,
    buttonSize: androidx.compose.ui.unit.Dp,
    onClick: () -> Unit,
) {
    val palette = LocalRadioPalette.current
    val transportLabel = stringResource(if (playing) R.string.player_stop else R.string.player_play)
    val shadows = remember { ShadowContext() }
    DisposableEffect(shadows, glowing) { onDispose { shadows.clearCache() } }
    val lit = enabled && glowing
    val glow = if (lit) Modifier.testTag("player-transport-glow")
        .radioGlowShadow(CircleShape, RadioHalo.transportFar, shadows) { palette.action }
        .radioGlowShadow(CircleShape, RadioHalo.transportNear, shadows) { palette.action }
        else Modifier
    Box(modifier = modifier, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            drawCircle(Brush.linearGradient(listOf(Color(0xFF736446), Color(0xFF302A20), Color(0xFF101214), Color(0xFF51432D), Color(0xFF95815A))))
            drawCircle(if (lit) Color(0xFFAC8C4F) else Color(0xFF746344), style = Stroke(1.dp.toPx()))
            drawCircle(Color(0xFF111315), radius = size.minDimension * .45f, style = Stroke(3.dp.toPx()))
            drawCircle(if (lit) Color(0xFF77603A) else Color(0xFF3F382A), radius = size.minDimension * .43f, style = Stroke(1.dp.toPx()))
        }
        Box(Modifier.size(buttonSize).then(glow)) {
            Surface(
                onClick = onClick,
                enabled = enabled,
                modifier = Modifier.fillMaxSize()
                    .border(1.dp, if (lit) palette.actionHover else if (enabled) Color(0xFFAD9360) else Color(0xFF5A5C57), CircleShape)
                    .semantics { contentDescription = transportLabel }.testTag("player-transport"),
                shape = CircleShape,
                color = if (enabled) palette.vinylCenter else palette.offlinePlay,
                contentColor = if (enabled) palette.action else palette.offlineIcon,
            ) {
                Box(Modifier.drawWithCache {
                    val face = Brush.linearGradient(if (lit) listOf(Color(0xFF58472B), Color(0xFF24221C), Color(0xFF332B1E))
                        else listOf(Color(0xFF3B3527), Color(0xFF171A1B), Color(0xFF24231F)))
                    val light = Brush.radialGradient(listOf(Color(0xFFFFE2A1).copy(alpha = if (lit) .26f else .12f), Color.Transparent),
                        center = androidx.compose.ui.geometry.Offset(size.width * .35f, size.height * .2f), radius = size.width * .7f)
                    onDrawBehind {
                        drawCircle(face); drawCircle(light)
                        drawArc(Color.White.copy(alpha = .16f), 205f, 110f, false, style = Stroke(1.dp.toPx()))
                        drawArc(Color.Black.copy(alpha = .5f), 20f, 120f, false, style = Stroke(2.dp.toPx()))
                    }
                },
                    contentAlignment = Alignment.Center) {
                    TransportIcon(playing, buttonSize * .4f, lit, enabled)
                }
            }
        }
    }
}

@Composable
private fun TransportIcon(playing: Boolean, iconSize: androidx.compose.ui.unit.Dp, glowing: Boolean, enabled: Boolean) {
    val palette = LocalRadioPalette.current
    val painter = painterResource(if (playing) de.solvex.radiomischwerk.core.design.R.drawable.ic_player_pause
        else de.solvex.radiomischwerk.core.design.R.drawable.ic_player_play)
    Box(contentAlignment = Alignment.Center) {
        if (glowing) Image(painter, contentDescription = null,
            modifier = Modifier.size(iconSize).blur(4.dp, BlurredEdgeTreatment.Unbounded).alpha(.55f),
            colorFilter = ColorFilter.tint(palette.action))
        Image(painter, contentDescription = null, modifier = Modifier.size(iconSize),
            colorFilter = ColorFilter.tint(if (glowing) palette.actionHover else if (enabled) palette.action else palette.offlineIcon))
    }
}
