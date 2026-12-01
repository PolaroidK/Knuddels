package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.background
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioPageWinterDecoration
import de.solvex.radiomischwerk.model.TrackHistoryEntry
import de.solvex.radiomischwerk.model.TrackHistorySnapshot
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.launch

private val historyZone = ZoneId.of("Europe/Berlin")
private val historyTime = DateTimeFormatter.ofPattern("HH:mm", Locale.GERMAN).withZone(historyZone)

@Composable
internal fun TrackHistoryList(history: TrackHistorySnapshot, modifier: Modifier = Modifier, pageText: de.solvex.radiomischwerk.model.PublicPageContent? = null) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val canExpand = history.entries.size > 5
    val entries = history.entries.take(if (expanded && canExpand) 10 else 5)
    val scrollState = rememberScrollState()
    val scope = rememberCoroutineScope()
    LaunchedEffect(canExpand) { if (!canExpand) expanded = false }
    BoxWithConstraints(modifier.fillMaxSize()) {
    val viewportHeight = maxHeight
    Column(Modifier.fillMaxSize().testTag("history-list").verticalScroll(scrollState)
        .heightIn(min = viewportHeight).padding(bottom = if (de.solvex.radiomischwerk.design.LocalRadioChristmas.current) 0.dp else 12.dp)) {
        val palette = LocalRadioPalette.current
        pageText?.let { content ->
            Column(Modifier.fillMaxWidth().padding(bottom = 16.dp).testTag("history-introduction")) {
                de.solvex.radiomischwerk.design.RadioPageIntroduction(content.heading, content.intro)
            }
        }
        Column(
            Modifier.fillMaxWidth().padding(top = 0.dp, bottom = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                stringResource(R.string.history_heading),
                modifier = Modifier.fillMaxWidth().semantics { heading() }.testTag("history-heading"),
                textAlign = TextAlign.Center,
                color = palette.text,
                fontFamily = OutfitFontFamily,
                fontWeight = FontWeight.SemiBold,
                fontSize = 16.sp,
                lineHeight = 22.sp,
            )
            if (history.hasError || history.entries.isEmpty()) {
                Text(
                    stringResource(when {
                        history.hasError && history.entries.isNotEmpty() -> R.string.history_stale
                        history.hasError -> R.string.history_error
                        history.isLoading -> R.string.history_loading
                        else -> R.string.history_empty
                    }),
                    modifier = Modifier.padding(top = 12.dp).testTag("history-feedback"),
                    color = if (history.hasError) palette.warning else palette.muted,
                    fontFamily = OutfitFontFamily,
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                )
            }
        }
        if (history.entries.isNotEmpty()) {
            val palette = LocalRadioPalette.current
            Row(
                Modifier.fillMaxWidth().background(palette.raised, RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp))
                    .padding(horizontal = 12.dp, vertical = 9.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                HistoryCell(stringResource(R.string.history_time), Modifier.width(historyTimeWidth()), header = true, textAlign = TextAlign.Center)
                HistoryCell(stringResource(R.string.history_title), Modifier.weight(1.15f), header = true, textAlign = TextAlign.Center)
                HistoryCell(stringResource(R.string.history_artist), Modifier.weight(1f), header = true, textAlign = TextAlign.Center)
            }
            entries.forEachIndexed { index, entry ->
                TrackHistoryRow(entry, isLast = index == entries.lastIndex)
            }
            // Die gesamte Historienseite hat einen gemeinsamen Scrollbereich.
            if (canExpand) {
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.Center) {
                    OutlinedButton(
                        onClick = {
                            expanded = !expanded
                            scope.launch { scrollState.scrollTo(0) }
                        },
                        modifier = Modifier.heightIn(min = 48.dp).testTag("history-expand"),
                        border = BorderStroke(1.dp, palette.actionRing),
                        colors = ButtonDefaults.outlinedButtonColors(containerColor = palette.raised, contentColor = palette.action),
                        contentPadding = PaddingValues(horizontal = 24.dp, vertical = 10.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text(stringResource(if (expanded) R.string.history_show_less else R.string.history_show_more), fontFamily = OutfitFontFamily)
                    }
                }
            }
        }
        if (de.solvex.radiomischwerk.design.LocalRadioChristmas.current) Spacer(Modifier.weight(1f))
        RadioPageWinterDecoration()
    }
    }
}

@Composable
private fun TrackHistoryRow(entry: TrackHistoryEntry, isLast: Boolean) {
    val palette = LocalRadioPalette.current
    val instant = Instant.ofEpochSecond(entry.timestampEpochSeconds)
    val shape = if (isLast) RoundedCornerShape(bottomStart = 14.dp, bottomEnd = 14.dp) else RoundedCornerShape(0.dp)
    Column(Modifier.fillMaxWidth().clip(shape).background(palette.surface).testTag("history-row:${entry.timestampEpochSeconds}")) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 9.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            HistoryCell(historyTime.format(instant), Modifier.width(historyTimeWidth()), fontSize = 14f)
            HistoryCell(entry.track.title, Modifier.weight(1.15f), bold = true)
            HistoryCell(entry.track.artist.ifEmpty { stringResource(R.string.history_not_supplied) }, Modifier.weight(1f))
        }
        if (!isLast) HorizontalDivider(color = palette.line.copy(alpha = .35f), thickness = 1.dp)
    }
}

@Composable
private fun HistoryCell(
    text: String,
    modifier: Modifier = Modifier,
    header: Boolean = false,
    bold: Boolean = false,
    fontSize: Float = if (header) 14f else 16f,
    color: Color = LocalRadioPalette.current.text,
    textAlign: TextAlign = TextAlign.Center,
) {
    Text(
        text, modifier = modifier, color = color, fontFamily = OutfitFontFamily,
        fontSize = fontSize.sp, lineHeight = (fontSize + 4).sp,
        fontWeight = if (header || bold) FontWeight.SemiBold else FontWeight.Normal,
        textAlign = textAlign,
    )
}

@Composable
private fun historyTimeWidth() = 58.dp * androidx.compose.ui.platform.LocalDensity.current.fontScale.coerceAtLeast(1f)
