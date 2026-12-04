package de.solvex.radiomischwerk.feature.playerwearui

import androidx.compose.animation.core.*
import androidx.compose.foundation.border
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.basicMarquee
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.graphics.shadow.ShadowContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material3.Text
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioHalo
import de.solvex.radiomischwerk.design.RadioHaloLayer
import de.solvex.radiomischwerk.design.radioWorkshopMaterial
import de.solvex.radiomischwerk.design.RadioWorkshopLine
import de.solvex.radiomischwerk.design.drawRadioWorkshopLights
import de.solvex.radiomischwerk.design.rememberRadioMotionAllowed
import de.solvex.radiomischwerk.model.*

@Composable
fun WearPlayerEntry(
    ui: PlayerUiModel,
    wishStatus: WishStatus?,
    phoneConnected: Boolean?,
    onTogglePlayback: () -> Unit,
    isAmbient: Boolean = false,
) {
    val palette = LocalRadioPalette.current
    val motionAllowed = rememberRadioMotionAllowed()
    val shimmer = if (!isAmbient && motionAllowed) rememberInfiniteTransition(label = "wear-workshop").animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(18_000, easing = LinearEasing), RepeatMode.Restart), label = "wear-gold-reflections",
    ) else rememberUpdatedState(.25f)
    val live = phoneConnected == true && ui.displayStatus == PlayerDisplayStatus.LIVE
    val progress = if (live && !isAmbient && motionAllowed) {
        rememberInfiniteTransition(label = "wear-radio-halo").animateFloat(
            initialValue = 0f, targetValue = 1f,
            animationSpec = infiniteRepeatable(tween(RadioHalo.cycleMillis, easing = LinearEasing), RepeatMode.Restart),
            label = "wear-halo-phase",
        )
    } else rememberUpdatedState(0f)
    val haloColors = remember(progress, live, isAmbient, motionAllowed) {
        derivedStateOf { if (live && !isAmbient && motionAllowed) RadioHalo.colorsAt(progress.value) else RadioHalo.iceBlue }
    }
    val shadows = remember { ShadowContext() }
    DisposableEffect(shadows) { onDispose { shadows.clearCache() } }
    if (isAmbient) {
        Box(Modifier.fillMaxSize().background(Color.Black), contentAlignment = Alignment.Center) {
            if (live) Canvas(Modifier.size(12.dp)) {
                drawCircle(Color.White, radius = 1.5.dp.toPx(), center = Offset(size.width / 2, size.height / 2))
            }
        }
        return
    }
    val status = stringResource(when (ui.displayStatus) {
        PlayerDisplayStatus.LIVE -> R.string.wear_status_live
        PlayerDisplayStatus.SENDEPAUSE -> R.string.wear_status_paused
        PlayerDisplayStatus.VERBINDE, PlayerDisplayStatus.VERBINDEN -> R.string.wear_status_connecting
        PlayerDisplayStatus.IN_VORBEREITUNG, PlayerDisplayStatus.PRUEFT -> R.string.wear_status_checking
        PlayerDisplayStatus.STREAMFEHLER -> R.string.wear_status_error
        PlayerDisplayStatus.GETRENNT, PlayerDisplayStatus.GESTOPPT -> R.string.wear_status_stopped
        PlayerDisplayStatus.STATUS_UNBEKANNT -> R.string.wear_status_unknown
        PlayerDisplayStatus.BEREIT -> R.string.wear_status_ready
    })
    val connectionStatus = when (phoneConnected) {
        false -> stringResource(R.string.wear_phone_disconnected)
        null -> stringResource(R.string.wear_status_checking)
        true -> status
    }
    val heading = when (ui.broadcastHeading.kind) {
        BroadcastHeadingKind.AUTODJ -> stringResource(R.string.wear_heading_autodj)
        BroadcastHeadingKind.LIVE -> stringResource(R.string.wear_heading_live)
        BroadcastHeadingKind.MODERATOR -> stringResource(R.string.wear_heading_moderator, ui.broadcastHeading.value.orEmpty())
        BroadcastHeadingKind.TOPIC -> ui.broadcastHeading.value.orEmpty()
        BroadcastHeadingKind.DEFAULT -> stringResource(R.string.wear_heading_default)
    }
    val wishLabel = wishStatus?.let { wish ->
        val position = wish.position
        if (wish.state == WishState.QUEUED && position != null) {
            stringResource(R.string.wear_wish_position, position)
        } else stringResource(when (wish.state) {
            WishState.PENDING -> R.string.wear_wish_pending
            WishState.RECEIVED -> R.string.wear_wish_received
            WishState.QUEUED -> R.string.wear_wish_queued
            WishState.PREPARING -> R.string.wear_wish_preparing
            WishState.PLAYING -> R.string.wear_wish_playing
            WishState.DONE -> R.string.wear_wish_done
            WishState.DISCARDED -> R.string.wear_wish_unavailable
        })
    }
    val playDescription = stringResource(R.string.wear_play)
    val stopDescription = stringResource(R.string.wear_stop)
    val pageCount = if (wishLabel != null) 4 else 3
    val pager = rememberPagerState(pageCount = { pageCount })
    LaunchedEffect(pageCount) {
        if (pager.currentPage >= pageCount) pager.scrollToPage(pageCount - 1)
    }
    BoxWithConstraints(Modifier.fillMaxSize().background(palette.playerBackdrop).testTag("wear-screen")) {
        val diameter = minOf(maxWidth, maxHeight)
        HorizontalPager(state = pager, modifier = Modifier.fillMaxSize().testTag("wear-pages")) { page ->
            Box(Modifier.fillMaxSize().then(if (page == 0) Modifier.radioWorkshopMaterial().drawWithCache {
                val lines = listOf(
                    RadioWorkshopLine(Offset(size.width * .14f, size.height * .36f), Offset(size.width * .26f, size.height * .24f)),
                    RadioWorkshopLine(Offset(size.width * .74f, size.height * .36f), Offset(size.width * .86f, size.height * .24f)),
                )
                onDrawBehind { drawRadioWorkshopLights(lines, shimmer.value) }
            } else Modifier)) {
                if (page == 0) {
                    val canControl = phoneConnected == true && ui.displayStatus != PlayerDisplayStatus.SENDEPAUSE
                    val wanted = phoneConnected == true && ui.wantsPlayback
                    Box(Modifier.align(Alignment.TopCenter).padding(top = diameter * 0.075f)
                        .size(diameter * 0.38f).testTag("wear-vinyl"), contentAlignment = Alignment.Center) {
                        Vinyl(Modifier.fillMaxSize()) { if (live) haloColors.value.core else Color.Transparent }
                        var control = Modifier.size(48.dp)
                        if (live) {
                            control = control
                                .wearGlow(CircleShape, RadioHalo.far, shadows) { haloColors.value.far }
                                .wearGlow(CircleShape, RadioHalo.medium, shadows) { haloColors.value.medium }
                                .wearGlow(CircleShape, RadioHalo.near, shadows) { haloColors.value.near }
                                .wearGlow(CircleShape, RadioHalo.core, shadows) { haloColors.value.core }
                        }
                        Box(control.clip(CircleShape)
                            .background(Brush.linearGradient(if (live) listOf(Color(0xFF58472B),Color(0xFF24221C),Color(0xFF332B1E))
                                else listOf(Color(0xFF3B3527),Color(0xFF171A1B),Color(0xFF24231F))))
                            .border(1.dp, if (live) palette.actionHover else if (canControl) palette.ratingEdge else palette.line, CircleShape)
                            .testTag("wear-transport")
                            .clickable(enabled = canControl, onClick = onTogglePlayback)
                            .semantics { contentDescription = if (wanted) stopDescription else playDescription },
                            contentAlignment = Alignment.Center) {
                            TransportIcon(wanted, if (live) palette.actionHover else if (canControl) palette.action else palette.muted)
                        }
                    }
                    val title = if (phoneConnected == true) ui.track?.title?.takeIf(String::isNotBlank)
                        ?: stringResource(R.string.wear_brand_name) else stringResource(R.string.wear_brand_name)
                    val subtitle = when (phoneConnected) {
                        false -> stringResource(R.string.wear_phone_disconnected_short)
                        null -> stringResource(R.string.wear_status_checking)
                        true -> ui.track?.artist?.takeIf(String::isNotBlank)
                            ?: if (ui.displayStatus == PlayerDisplayStatus.STATUS_UNBEKANNT)
                                stringResource(R.string.wear_status_unknown_short) else status
                    }
                    Column(Modifier.align(Alignment.TopCenter).padding(top = diameter * 0.49f)
                        .width(diameter * 0.70f).height(diameter * 0.34f).clipToBounds(),
                        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                        Text(title, Modifier.fillMaxWidth().basicMarquee(iterations = Int.MAX_VALUE).testTag("wear-title"),
                            fontFamily = OutfitFontFamily, fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp, lineHeight = 17.sp, color = palette.text,
                            textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Clip)
                        Text(subtitle, Modifier.fillMaxWidth().basicMarquee(iterations = Int.MAX_VALUE).testTag("wear-subtitle"),
                            fontFamily = OutfitFontFamily, fontSize = 12.sp, lineHeight = 14.sp,
                            color = if (phoneConnected == false) palette.warning else palette.muted,
                            textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Clip)
                    }
                } else {
                    val label = stringResource(when (page) {
                        1 -> R.string.wear_status_label
                        2 -> R.string.wear_program_label
                        else -> R.string.wear_wish_label
                    })
                    val value = when (page) {
                        1 -> connectionStatus
                        2 -> if (phoneConnected != true && ui.broadcastHeading.kind == BroadcastHeadingKind.DEFAULT)
                            stringResource(R.string.wear_status_unknown) else heading
                        else -> wishLabel.orEmpty()
                    }
                    // Ein eingeschriebenes Quadrat bleibt mit allen Ecken innerhalb des Runddisplays.
                    Column(Modifier.align(Alignment.Center).size(diameter * 0.70f).testTag("wear-detail-$page"),
                        horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(label, fontFamily = OutfitFontFamily, fontWeight = FontWeight.Medium,
                            fontSize = 11.sp, lineHeight = 13.sp, letterSpacing = 1.sp,
                            color = palette.action, textAlign = TextAlign.Center)
                        Spacer(Modifier.height(6.dp))
                        Box(Modifier.width(22.dp).height(1.dp).background(palette.action.copy(alpha = 0.4f)))
                        Spacer(Modifier.height(6.dp))
                        Box(Modifier.weight(1f).fillMaxWidth().clipToBounds(), contentAlignment = Alignment.Center) {
                            Text(value, Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).testTag("wear-value-$page"),
                                fontFamily = OutfitFontFamily,
                                fontWeight = if (page == 3 && wishStatus?.position != null) FontWeight.SemiBold else FontWeight.Normal,
                                fontSize = if (page == 3 && wishStatus?.position != null) 20.sp else 14.sp,
                                lineHeight = if (page == 3 && wishStatus?.position != null) 24.sp else 18.sp,
                                color = if (page == 1 && phoneConnected == false) palette.warning else palette.text,
                                textAlign = TextAlign.Center)
                        }
                    }
                }
            }
        }
        val pageDescription = stringResource(R.string.wear_page_position, pager.currentPage + 1, pageCount)
        Row(Modifier.align(Alignment.BottomCenter).padding(bottom = diameter * 0.065f)
            .testTag("wear-page-indicator").semantics { contentDescription = pageDescription },
            horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            repeat(pageCount) { index ->
                Box(Modifier.size(if (index == pager.currentPage) 5.dp else 3.dp).clip(CircleShape)
                    .background(palette.action.copy(alpha = if (index == pager.currentPage) 1f else 0.25f)))
            }
        }
    }
}

private fun Modifier.wearGlow(
    shape: Shape,
    layer: RadioHaloLayer,
    shadows: ShadowContext,
    colour: () -> Color,
) = drawWithCache {
    val shadow = Shadow(radius = layer.radius.dp, color = Color.White, spread = layer.spread.dp)
    val painter = shadows.createDropShadowPainter(shape, shadow)
    onDrawWithContent {
        with(painter) {
            draw(size, colorFilter = ColorFilter.tint(colour().copy(alpha = layer.opacity * RadioHalo.strength)))
        }
        drawContent()
    }
}

@Composable
private fun Vinyl(modifier: Modifier, centerColor: () -> Color) {
    val palette = LocalRadioPalette.current
    Canvas(modifier) {
        drawCircle(Brush.linearGradient(listOf(Color(0xFF736446),Color(0xFF302A20),Color(0xFF101214),Color(0xFF51432D),Color(0xFF95815A))))
        drawCircle(palette.vinylEdge, style = Stroke(1.dp.toPx()))
        drawCircle(Color(0xFF111315), radius = size.minDimension * .45f, style = Stroke(3.dp.toPx()))
        drawCircle(Color(0xFF6B5838), radius = size.minDimension * .42f, style = Stroke(1.dp.toPx()))
        val light = centerColor()
        if (light != Color.Transparent) drawCircle(light.copy(alpha = .45f), radius = size.minDimension * .49f, style = Stroke(1.dp.toPx()))
    }
}

@Composable
private fun TransportIcon(playing: Boolean, color: Color) {
    Canvas(Modifier.size(24.dp)) {
        if (playing) {
            drawRoundRect(color, Offset(size.width * 0.2f, size.height * 0.2f), androidx.compose.ui.geometry.Size(size.width * 0.6f, size.height * 0.6f), androidx.compose.ui.geometry.CornerRadius(2.dp.toPx()))
        } else {
            val triangle = androidx.compose.ui.graphics.Path().apply {
                moveTo(size.width * 0.24f, size.height * 0.10f)
                lineTo(size.width * 0.84f, size.height * 0.5f)
                lineTo(size.width * 0.24f, size.height * 0.90f)
                close()
            }
            drawPath(triangle, color)
        }
    }
}
