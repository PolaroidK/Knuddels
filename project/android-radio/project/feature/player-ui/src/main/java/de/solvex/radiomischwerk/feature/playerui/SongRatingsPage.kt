package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.border
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.foundation.background
import androidx.compose.foundation.hoverable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.*
import de.solvex.radiomischwerk.model.*
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun SongRatingsPage(state: SongRatingsState, onRate: (String, Int) -> Unit, onRetry: (String) -> Unit, onRefresh: () -> Unit, pageText: PublicPageContent? = null) {
    val palette = LocalRadioPalette.current
    BoxWithConstraints(Modifier.fillMaxSize().background(palette.canvas)) {
    val viewportHeight = maxHeight
    Column(Modifier.fillMaxSize().testTag("charts-page").verticalScroll(rememberScrollState())
        .heightIn(min = viewportHeight).padding(bottom = if (LocalRadioChristmas.current) 0.dp else 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        RadioPageIntroduction(pageText?.heading ?: stringResource(R.string.charts_title),
            pageText?.intro ?: stringResource(R.string.charts_description))
        val recent = state.recent
        if (state.visibility != ChartsVisibility.VISIBLE) {
            Text(stringResource(R.string.charts_unavailable), color = palette.muted, fontFamily = OutfitFontFamily)
            RefreshButton(onRefresh)
        } else {
            recent?.let {
                Text(YearMonth.parse(it.month).format(DateTimeFormatter.ofPattern("MMMM uuuu", Locale.GERMAN)),
                    color = palette.action, fontFamily = OutfitFontFamily, fontSize = 14.sp)
            }
            if (state.loadFailed) {
                Text(stringResource(R.string.charts_unavailable), color = palette.muted, fontFamily = OutfitFontFamily)
                RefreshButton(onRefresh)
            } else if (recent == null) {
                Text(stringResource(R.string.charts_loading), color = palette.muted, fontFamily = OutfitFontFamily)
            }
            if (recent?.songs?.isEmpty() == true && !state.loadFailed) {
                Text(stringResource(R.string.charts_empty), color = palette.muted, fontFamily = OutfitFontFamily)
            }
            recent?.songs?.forEachIndexed { index, song ->
                if (index > 0) Spacer(Modifier.fillMaxWidth().height(1.dp).background(palette.line))
                SongRatingRow(song, state.actions[song.id], enabled = !state.loadFailed,
                    onRate = { onRate(song.id, it) }, onRetry = { onRetry(song.id) })
            }
        }
        if (LocalRadioChristmas.current) Spacer(Modifier.weight(1f))
        RadioPageWinterDecoration()
    }
    }
}

@Composable
private fun RefreshButton(onClick: () -> Unit) {
    TextButton(onClick = onClick) {
        Text(stringResource(R.string.charts_retry), color = LocalRadioPalette.current.action, fontFamily = OutfitFontFamily)
    }
}

internal val RatingStarFilled = androidx.compose.ui.semantics.SemanticsPropertyKey<Boolean>("RatingStarFilled")

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SongRatingRow(song: RatedSong, action: SongRatingAction?, enabled: Boolean, onRate: (Int) -> Unit, onRetry: () -> Unit) {
    val palette = LocalRadioPalette.current
    val christmas = LocalRadioChristmas.current
    var hovered by remember(song.id) { mutableStateOf<Int?>(null) }
    val starsEnabled = enabled && action?.saving != true
    val displayedStars = when {
        action?.saving == true && action.proposedStars > 0 -> action.proposedStars
        !starsEnabled -> song.stars
        else -> hovered ?: song.stars
    }
    BoxWithConstraints(Modifier.fillMaxWidth().padding(vertical = 12.dp).testTag("rated-song-${song.id}")) {
        val wide = maxWidth >= 620.dp && androidx.compose.ui.platform.LocalDensity.current.fontScale <= 1.3f
        val textAlignment = if (wide) TextAlign.Start else TextAlign.Center
        val copy: @Composable (Modifier) -> Unit = { modifier ->
            Column(modifier.testTag("rated-copy-${song.id}"), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(song.title, Modifier.fillMaxWidth(), color = palette.text, fontFamily = OutfitFontFamily, fontWeight = FontWeight.SemiBold,
                    fontSize = 22.sp, lineHeight = 28.sp, textAlign = textAlignment)
                if (song.artist.isNotBlank()) Text(song.artist, Modifier.fillMaxWidth(), color = palette.text, fontFamily = OutfitFontFamily,
                    fontSize = 16.sp, lineHeight = 23.sp, textAlign = textAlignment)
            }
        }
        val rating: @Composable () -> Unit = {
            Column(Modifier.width(256.dp).testTag("rating-block-${song.id}"), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                val ratingLabel = stringResource(R.string.charts_rate_song, song.title, song.artist)
                Row(Modifier.fillMaxWidth().selectableGroup().semantics { contentDescription = ratingLabel }
                    .clip(androidx.compose.foundation.shape.RoundedCornerShape(50))
                    .background(androidx.compose.ui.graphics.Brush.linearGradient(listOf(palette.ratingTop, palette.ratingBottom)))
                    .border(1.dp, palette.ratingEdge, androidx.compose.foundation.shape.RoundedCornerShape(50))
                    .drawBehind {
                        drawRect(androidx.compose.ui.graphics.Brush.radialGradient(
                            listOf(palette.ratingEdge.copy(alpha = .16f), androidx.compose.ui.graphics.Color.Transparent),
                            center = androidx.compose.ui.geometry.Offset(size.width * .38f, 0f), radius = size.width * .7f))
                        drawLine(androidx.compose.ui.graphics.Color.White.copy(alpha = .09f),
                            androidx.compose.ui.geometry.Offset(20.dp.toPx(), 1.dp.toPx()),
                            androidx.compose.ui.geometry.Offset(size.width - 20.dp.toPx(), 1.dp.toPx()), 1.dp.toPx())
                        drawLine(androidx.compose.ui.graphics.Color.Black.copy(alpha = .3f),
                            androidx.compose.ui.geometry.Offset(20.dp.toPx(), size.height - 2.dp.toPx()),
                            androidx.compose.ui.geometry.Offset(size.width - 20.dp.toPx(), size.height - 2.dp.toPx()), 2.dp.toPx())
                    }.padding(horizontal = 8.dp, vertical = 4.dp).testTag("rating-bar-${song.id}")) {
                    (1..5).forEach { value ->
                        val interaction = remember(song.id, value) { MutableInteractionSource() }
                        val isHovered by interaction.collectIsHoveredAsState()
                        var focused by remember { mutableStateOf(false) }
                        LaunchedEffect(isHovered, starsEnabled) {
                            if (starsEnabled && isHovered) hovered = value else if (hovered == value) hovered = null
                        }
                        val unit = if (christmas) {
                            if (value == 1) R.string.charts_ornament else R.string.charts_ornaments
                        } else if (value == 1) R.string.charts_star else R.string.charts_stars
                        val label = stringResource(R.string.charts_stars_label, value, stringResource(unit))
                        val lit = value <= displayedStars
                        val colour = if (hovered != null && lit) palette.actionHover else if (lit) palette.action else palette.ratingOutline
                        Box(Modifier.size(48.dp).testTag("rating-${song.id}-$value")
                            .onFocusChanged { focused = it.isFocused }
                            .hoverable(interaction, enabled = starsEnabled)
                            .selectable(selected = song.stars == value, enabled = starsEnabled, role = Role.RadioButton,
                                onClick = { hovered = null; onRate(value) })
                            .semantics { contentDescription = label; this[RatingStarFilled] = lit }
                            .then(if (focused) Modifier.border(2.dp, palette.actionHover, androidx.compose.foundation.shape.CircleShape) else Modifier),
                            contentAlignment = Alignment.Center) {
                            val iconColor = colour.copy(alpha = if (starsEnabled) 1f else .65f)
                            if (christmas) {
                                RatingOrnament(lit, hovered != null, starsEnabled, Modifier.size(36.dp).testTag("rating-ornament-${song.id}-$value"))
                            } else {
                                androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(if (lit)
                                    de.solvex.radiomischwerk.core.design.R.drawable.ic_rating_star_filled else
                                    de.solvex.radiomischwerk.core.design.R.drawable.ic_rating_star_outline), null,
                                    Modifier.size(25.dp), colorFilter = androidx.compose.ui.graphics.ColorFilter.tint(iconColor))
                            }
                        }
                    }
                }
                val message = when {
                    action?.saving == true -> stringResource(if (action.proposedStars == 0) R.string.charts_removing else R.string.charts_saving)
                    action?.failed == true -> stringResource(if (action.proposedStars == 0) R.string.charts_remove_failed else R.string.charts_save_failed)
                    song.stars > 0 -> stringResource(if (christmas) R.string.charts_ornament_value else R.string.charts_value, song.stars)
                    else -> stringResource(R.string.charts_unrated)
                }
                Text(message, Modifier.fillMaxWidth().padding(horizontal = 8.dp).testTag("rating-feedback-${song.id}"),
                    color = if (action?.failed == true) palette.warning else if (song.stars > 0 && action?.saving != true) palette.action else palette.muted,
                    fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp, textAlign = textAlignment)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (wide) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                copy(Modifier.weight(1f)); rating()
            } else Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)) { copy(Modifier.fillMaxWidth()); rating() }
            if (song.stars > 0 || action?.failed == true) FlowRow(
                Modifier.fillMaxWidth().testTag("rating-actions-${song.id}"),
                horizontalArrangement = if (wide) Arrangement.End else Arrangement.Center) {
                if (song.stars > 0) TextButton(onClick = { hovered = null; onRate(0) }, enabled = starsEnabled,
                    modifier = Modifier.heightIn(min = 48.dp).testTag("rating-remove-${song.id}")) {
                    Text(stringResource(R.string.charts_remove), color = if (starsEnabled) palette.action else palette.muted,
                        fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 22.sp)
                }
                if (action?.failed == true) RefreshButton(onRetry)
            }
        }
    }
}

@Composable
private fun RatingOrnament(filled: Boolean, preview: Boolean, enabled: Boolean, modifier: Modifier) {
    val matrix = remember(filled, preview) {
        androidx.compose.ui.graphics.ColorMatrix().apply {
            if (!filled) setToSaturation(.12f)
            val brightness = if (!filled) 1.2f else if (preview) 1.16f else 1f
            for (row in 0..2) for (column in 0..3) this[row, column] *= brightness
        }
    }
    androidx.compose.foundation.Image(
        painter = androidx.compose.ui.res.painterResource(R.drawable.xmas_kugel),
        contentDescription = null,
        modifier = modifier.then(if (enabled) Modifier else Modifier.alpha(.65f)),
        colorFilter = androidx.compose.ui.graphics.ColorFilter.colorMatrix(matrix),
    )
}
