package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import de.solvex.radiomischwerk.design.*
import de.solvex.radiomischwerk.model.*
import java.util.Locale

@Composable
internal fun SleepTimerControl(timer: SleepTimerState?, christmas: Boolean = false, onSetTimer: (Int?, Boolean) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var fade by remember(timer?.fadeOut) { mutableStateOf(timer?.fadeOut ?: false) }
    val palette = LocalRadioPalette.current
    val seconds = timer?.remainingSeconds
    val clock = seconds?.let { String.format(Locale.GERMAN, "%d:%02d", it / 60, it % 60) }
    val description = if (seconds == null) stringResource(R.string.player_sleep_timer) else
        stringResource(R.string.player_sleep_remaining_accessibility, seconds / 60, seconds % 60)
    val activeLabel = stringResource(R.string.player_sleep_active)
    // Kleine sichtbare Nebenaktion, weiterhin mit vollständiger 48-dp-Bedienfläche.
    Surface(onClick = { fade = timer?.fadeOut ?: fade; open = true },
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("player-sleep-timer")
            .semantics { contentDescription = description; if (timer != null) stateDescription = activeLabel },
        color = Color.Transparent,
        shape = CircleShape) {
        Box(contentAlignment = Alignment.Center) {
            val stacked = LocalDensity.current.fontScale > 1.3f
            val color = if (christmas) (if (timer == null) ChristmasCream else ChristmasGold)
                else if (timer == null) palette.muted else palette.action
            val icon: @Composable () -> Unit = { TimerMoon(Modifier.size(16.dp), color) }
            val label: @Composable (Modifier) -> Unit = { modifier ->
                Text(clock ?: stringResource(R.string.player_sleep_short), color = color,
                    modifier = modifier,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp, maxLines = 1, softWrap = false,
                    fontWeight = if (timer == null) FontWeight.Medium else FontWeight.SemiBold)
            }
            if (stacked) Column(Modifier.padding(vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(2.dp)) { icon(); label(Modifier.fillMaxWidth()) }
            else Row(
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                icon(); label(Modifier.weight(1f))
            }
        }
    }
    if (open) SleepTimerDialog(timer, clock, fade, { fade = it }, { open = false }, onSetTimer, christmas)
}

@Composable
private fun TimerMoon(modifier: Modifier, color: Color) {
    Image(painterResource(de.solvex.radiomischwerk.core.design.R.drawable.ic_player_sleep_timer), null,
        modifier, colorFilter = ColorFilter.tint(color))
}

@Composable
private fun SleepTimerDialog(timer: SleepTimerState?, clock: String?, fade: Boolean,
    onFadeChange: (Boolean) -> Unit, onDismiss: () -> Unit, onSetTimer: (Int?, Boolean) -> Unit, christmas: Boolean) {
    val palette = if (christmas) RadioChristmasPalette else LocalRadioPalette.current
    val maxHeight = LocalConfiguration.current.screenHeightDp.dp * .9f
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.padding(horizontal = 20.dp).widthIn(max = 400.dp).fillMaxWidth().heightIn(max = maxHeight)
            .testTag("sleep-timer-dialog"), color = palette.surface,
            shape = RoundedCornerShape(24.dp), border = BorderStroke(1.dp, palette.actionRing)) {
            Column(Modifier.background(Brush.verticalGradient(listOf(palette.ratingTop, palette.surface, palette.surface)))
                .padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Box(Modifier.size(40.dp).background(palette.action.copy(alpha = .08f), CircleShape), contentAlignment = Alignment.Center) {
                            TimerMoon(Modifier.size(23.dp), palette.action)
                        }
                        Text(stringResource(R.string.player_sleep_short), Modifier.weight(1f).semantics { heading() },
                            color = palette.action, fontFamily = FrauncesFontFamily, fontWeight = FontWeight.SemiBold,
                            fontSize = 24.sp, lineHeight = 30.sp)
                    }
                    Text(stringResource(R.string.player_sleep_intro), color = palette.muted,
                        fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 23.sp)
                    if (clock != null) Text(stringResource(R.string.player_sleep_remaining, clock),
                        Modifier.testTag("sleep-timer-remaining"), color = palette.action,
                        fontFamily = OutfitFontFamily, fontSize = 24.sp, lineHeight = 30.sp, fontWeight = FontWeight.SemiBold)
                    BoxWithConstraints(Modifier.fillMaxWidth()) {
                        val horizontal = maxWidth >= 260.dp && LocalDensity.current.fontScale <= 1.3f
                        val choice: @Composable (Int, Modifier) -> Unit = { minutes, modifier ->
                            val selected = timer?.durationMinutes == minutes
                            val label = stringResource(R.string.player_sleep_minutes, minutes)
                            Surface(onClick = {
                                // Schließen und unveränderte Auswahl verlängern die laufende Frist nicht.
                                if (!selected || fade != timer?.fadeOut) onSetTimer(minutes, fade)
                                onDismiss()
                            }, modifier = modifier.heightIn(min = 48.dp).testTag("sleep-timer-$minutes")
                                .semantics { this.selected = selected; role = Role.RadioButton; contentDescription = label },
                                color = if (selected) palette.action else palette.input,
                                border = BorderStroke(1.dp, if (selected) palette.action else palette.actionRing),
                                shape = CircleShape) {
                                Box(Modifier.padding(horizontal = 8.dp, vertical = 12.dp), contentAlignment = Alignment.Center) {
                                    Text(stringResource(R.string.player_sleep_minutes_short, minutes),
                                        color = if (selected) palette.controlIcon else palette.action, fontFamily = OutfitFontFamily,
                                        fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 22.sp)
                                }
                            }
                        }
                        if (horizontal) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            SleepTimer.minutes.forEach { choice(it, Modifier.weight(1f)) }
                        } else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            SleepTimer.minutes.forEach { choice(it, Modifier.fillMaxWidth()) }
                        }
                    }
                    HorizontalDivider(color = palette.actionRing.copy(alpha = .45f))
                    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .toggleable(fade, role = Role.Switch, onValueChange = onFadeChange).testTag("sleep-timer-fade"),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.player_sleep_fade_title), color = palette.text,
                                fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 23.sp)
                            Text(stringResource(R.string.player_sleep_fade_duration), color = palette.muted,
                                fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp)
                        }
                        Switch(checked = fade, onCheckedChange = null, colors = SwitchDefaults.colors(
                            checkedThumbColor = palette.controlIcon, checkedTrackColor = palette.action,
                            checkedBorderColor = palette.action, uncheckedThumbColor = palette.muted,
                            uncheckedTrackColor = palette.input, uncheckedBorderColor = palette.line))
                    }
                    if (timer != null) OutlinedButton(onClick = { onSetTimer(null, false); onDismiss() },
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("sleep-timer-cancel"),
                        shape = CircleShape, border = BorderStroke(1.dp, palette.actionRing),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = palette.action)) {
                        Text(stringResource(R.string.player_sleep_cancel), fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 22.sp)
                    }
                }
                TextButton(onClick = onDismiss, modifier = Modifier.align(Alignment.End).heightIn(min = 48.dp),
                    colors = ButtonDefaults.textButtonColors(contentColor = palette.action)) {
                    Text(stringResource(R.string.team_profile_close), fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 22.sp)
                }
            }
        }
    }
}
