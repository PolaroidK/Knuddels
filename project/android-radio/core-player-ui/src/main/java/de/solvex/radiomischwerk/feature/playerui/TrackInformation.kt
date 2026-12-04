package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.background
import androidx.compose.foundation.basicMarquee
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.input.key.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.*
import de.solvex.radiomischwerk.model.*

/** Vollständiger Titel in der Semantik; langes Material läuft nur innerhalb seiner Textfläche. */
@Composable
internal fun CompactTrackInformation(ui: PlayerUiModel, onClick: () -> Unit) {
    val palette = LocalRadioPalette.current
    val knownTitle = ui.track?.title?.takeIf(String::isNotBlank)
    val title = knownTitle ?: stringResource(R.string.player_track_information_missing)
    val trackLine = ui.track?.artist?.takeIf(String::isNotBlank)?.let { "$title – $it" } ?: title
    val anchor = LocalPlayerVinylAnchor.current
    val moving = rememberPlayerHaloMode(true) == RadioHaloMode.ANIMATED
    val openLabel = stringResource(R.string.player_open_information)
    Surface(onClick = onClick, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
        .testTag("player-track-summary").semantics { contentDescription = openLabel },
        color = androidx.compose.ui.graphics.Color.Transparent) {
        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.player_now_playing), Modifier.fillMaxWidth().testTag("player-now-playing").onGloballyPositioned { anchor?.reserve("label", it) },
                    onTextLayout = { layout -> anchor?.textWidth("label", (0 until layout.lineCount).maxOf { layout.getLineRight(it) }) },
                    color = palette.action, fontFamily = OutfitFontFamily, fontSize = 12.sp,
                    fontWeight = FontWeight.Bold, lineHeight = 16.sp, maxLines = 2)
                val marquee = if (moving && knownTitle != null) Modifier.basicMarquee(iterations = Int.MAX_VALUE, velocity = 26.dp) else Modifier
                Text(trackLine, Modifier.fillMaxWidth().clipToBounds().then(marquee).testTag("player-track-title").onGloballyPositioned { anchor?.reserve("title", it) },
                    onTextLayout = { anchor?.textWidth("title", it.getLineRight(0)) },
                    color = palette.text, fontFamily = OutfitFontFamily, fontWeight = FontWeight.SemiBold,
                    fontSize = if (knownTitle == null) 14.sp else 20.sp,
                    lineHeight = if (knownTitle == null) 18.sp else 26.sp,
                    maxLines = if (knownTitle == null) 2 else 1, softWrap = knownTitle == null,
                    overflow = if (moving && knownTitle != null) TextOverflow.Clip else TextOverflow.Ellipsis)
            }
            Box(Modifier.width(18.dp).heightIn(min = 48.dp), contentAlignment = Alignment.Center) {
                androidx.compose.foundation.Canvas(Modifier.size(18.dp).onGloballyPositioned { anchor?.reserve("chevron", it) }.testTag("player-info-chevron").clearAndSetSemantics {}) {
                    val chevron = androidx.compose.ui.graphics.Path().apply {
                        moveTo(size.width * .35f, size.height * .25f)
                        lineTo(size.width * .65f, size.height * .5f)
                        lineTo(size.width * .35f, size.height * .75f)
                    }
                    drawPath(chevron, palette.action, style = androidx.compose.ui.graphics.drawscope.Stroke(
                        width = 1.8.dp.toPx(), cap = androidx.compose.ui.graphics.StrokeCap.Round,
                        join = androidx.compose.ui.graphics.StrokeJoin.Round))
                }
            }
        }
    }
}

@Composable
internal fun CompactPlayerInformation(ui: PlayerUiModel, topic: String, moderation: String,
                                      onDismiss: () -> Unit) {
    val palette = LocalRadioPalette.current
    val closeLabel = stringResource(R.string.player_details_close)
    val maxHeight = androidx.compose.ui.platform.LocalConfiguration.current.screenHeightDp.dp * .85f
    androidx.compose.ui.window.Dialog(onDismissRequest = onDismiss,
        properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.padding(horizontal = 16.dp).widthIn(max = 440.dp).fillMaxWidth().heightIn(max = maxHeight)
            .testTag("player-info-dialog").onPreviewKeyEvent { event ->
                if (event.key == Key.Escape && event.type == KeyEventType.KeyUp) { onDismiss(); true } else false
            }, color = palette.surface, shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp),
            border = androidx.compose.foundation.BorderStroke(1.dp, palette.actionRing)) {
            Box(Modifier.background(palette.surface)) {
                val labels = listOf(stringResource(R.string.player_information_title_label),
                    stringResource(R.string.player_information_artist_label),
                    stringResource(R.string.player_information_program_label),
                    stringResource(R.string.player_information_moderation_label))
                val measurer = androidx.compose.ui.text.rememberTextMeasurer()
                val density = androidx.compose.ui.platform.LocalDensity.current
                val labelStyle = androidx.compose.ui.text.TextStyle(fontFamily = OutfitFontFamily,
                    fontSize = 15.sp, fontWeight = FontWeight.Medium)
                val labelWidth = with(density) { labels.maxOf { measurer.measure(it, labelStyle).size.width }.toDp() }
                Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
                    .padding(horizontal = 22.dp, vertical = 26.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    PlayerInformationField(labels[0],
                        ui.track?.title?.takeIf(String::isNotBlank) ?: stringResource(R.string.player_track_information_missing),
                        "player-info-title", labelWidth, Modifier.padding(end = 38.dp), prominent = true)
                    ui.track?.artist?.takeIf(String::isNotBlank)?.let { artist ->
                        PlayerInformationField(labels[1], artist, "player-info-artist", labelWidth)
                    }
                    androidx.compose.material3.HorizontalDivider(Modifier.padding(vertical = 3.dp), color = palette.line)
                    PlayerInformationField(labels[2], topic, "player-info-topic", labelWidth)
                    PlayerInformationField(labels[3], moderation, "player-info-moderation", labelWidth)
                }
                androidx.compose.material3.IconButton(onClick = onDismiss,
                    modifier = Modifier.align(Alignment.TopEnd).padding(4.dp).size(48.dp).testTag("player-info-close")
                        .semantics { contentDescription = closeLabel }) {
                    androidx.compose.foundation.Canvas(Modifier.size(16.dp)) {
                        val stroke = 1.6.dp.toPx()
                        drawLine(palette.action, androidx.compose.ui.geometry.Offset(2.dp.toPx(), 2.dp.toPx()),
                            androidx.compose.ui.geometry.Offset(size.width - 2.dp.toPx(), size.height - 2.dp.toPx()),
                            strokeWidth = stroke, cap = androidx.compose.ui.graphics.StrokeCap.Round)
                        drawLine(palette.action, androidx.compose.ui.geometry.Offset(size.width - 2.dp.toPx(), 2.dp.toPx()),
                            androidx.compose.ui.geometry.Offset(2.dp.toPx(), size.height - 2.dp.toPx()),
                            strokeWidth = stroke, cap = androidx.compose.ui.graphics.StrokeCap.Round)
                    }
                }
            }
        }
    }
}

@Composable
private fun PlayerInformationField(label: String, value: String, tag: String,
                                   labelWidth: androidx.compose.ui.unit.Dp, modifier: Modifier = Modifier, prominent: Boolean = false) {
    val palette = LocalRadioPalette.current
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val stacked = androidx.compose.ui.platform.LocalDensity.current.fontScale > 1.3f || maxWidth < labelWidth + 110.dp
        if (stacked) Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, color = palette.action, fontFamily = OutfitFontFamily,
                fontWeight = FontWeight.Medium, fontSize = 15.sp, lineHeight = 22.sp)
            Text(value, Modifier.fillMaxWidth().testTag(tag), color = palette.text,
                fontFamily = OutfitFontFamily, fontSize = if (prominent) 20.sp else 18.sp, lineHeight = 27.sp,
                fontWeight = if (prominent) FontWeight.SemiBold else FontWeight.Normal)
        } else Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
            Text(label, Modifier.width(labelWidth).alignByBaseline(), color = palette.action, fontFamily = OutfitFontFamily,
                fontWeight = FontWeight.Medium, fontSize = 15.sp, lineHeight = 27.sp)
            Text(value, Modifier.weight(1f).alignByBaseline().testTag(tag), color = palette.text,
                fontFamily = OutfitFontFamily, fontSize = if (prominent) 20.sp else 18.sp, lineHeight = 27.sp,
                fontWeight = if (prominent) FontWeight.SemiBold else FontWeight.Normal)
        }
    }
}

@Composable
internal fun RadioDetailsDialog(title: String, onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    RadioContentDialog(title, stringResource(R.string.player_details_close), onDismiss, content = content)
}
