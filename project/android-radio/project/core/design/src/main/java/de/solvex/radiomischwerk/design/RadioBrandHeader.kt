package de.solvex.radiomischwerk.design

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.core.design.R

enum class RadioNavigationIcon { START, TEAM, WISHBOX, SCHEDULE, HISTORY, CHARTS, LOCK }

data class RadioNavigationItem(
    val route: String,
    val label: String,
    val icon: RadioNavigationIcon,
    val enabled: Boolean = true,
    val unavailableReason: String? = null,
)

/** Markenkopf ohne Menü; die dauerhafte Navigation steht am unteren Bildschirmrand. */
@Composable
fun RadioBrandHeader(modifier: Modifier = Modifier, compact: Boolean = false,
    onBrandTap: ((Boolean) -> Unit)? = null, actions: (@Composable () -> Unit)? = null) {
    val palette = LocalRadioPalette.current
    val christmas = LocalRadioChristmas.current
    Column(modifier.fillMaxWidth()) {
        Box {
            Row(Modifier.fillMaxWidth().heightIn(min = if (compact && actions == null) 32.dp else 52.dp),
                verticalAlignment = Alignment.CenterVertically) {
                BasicText(stringResource(R.string.brand_name), modifier = if (onBrandTap == null) Modifier else Modifier.testTag("brand-mischwerk").clickable(
                    interactionSource = remember { MutableInteractionSource() }, indication = null) { onBrandTap(true) }, style = TextStyle(
                    color = palette.text, fontFamily = OutfitFontFamily, fontSize = 21.sp,
                    fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.945).sp))
                Spacer(Modifier.width(12.dp))
                Box(Modifier.width(1.dp).height(28.dp).background(palette.line))
                Spacer(Modifier.width(12.dp))
                BasicText(stringResource(R.string.brand_radio_label), modifier = if (onBrandTap == null) Modifier else Modifier.testTag("brand-radio").clickable(
                    interactionSource = remember { MutableInteractionSource() }, indication = null) { onBrandTap(false) }, style = TextStyle(
                    color = palette.action, fontFamily = OutfitFontFamily, fontSize = 21.sp,
                    fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.945).sp))
                if (actions != null) { Spacer(Modifier.weight(1f)); actions() }
            }
        }
        val rule = if (christmas) Brush.horizontalGradient(listOf(palette.line, palette.actionHover, palette.line))
            else Brush.horizontalGradient(listOf(palette.line, palette.line))
        Box(Modifier.fillMaxWidth().height(1.dp).background(rule))
    }
}

/** Fünf gleich breite Ziele ohne Scrollen; Namen bleiben für Bedienungshilfen und langes Drücken erhalten. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RadioIconNavigation(
    items: List<RadioNavigationItem>,
    selectedRoute: String,
    onNavigate: (String) -> Unit,
    modifier: Modifier = Modifier,
    onUnavailableClick: ((RadioNavigationItem) -> Unit)? = null,
) {
    val palette = LocalRadioPalette.current
    val christmas = LocalRadioChristmas.current
    val lockedDescription = stringResource(R.string.navigation_locked)
    Row(modifier.fillMaxWidth().testTag("navigation-bar").selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        items.forEach { item ->
            val isSelected = item.route == selectedRoute
            val shape = RoundedCornerShape(8.dp)
            val tooltipText = if (item.enabled) item.label else item.unavailableReason
                ?: stringResource(R.string.navigation_locked_tooltip, item.label)
            Box(Modifier.weight(1f)) {
                TooltipBox(
                    positionProvider = TooltipDefaults.rememberTooltipPositionProvider(),
                    tooltip = {
                        PlainTooltip(containerColor = palette.raised, contentColor = palette.text) {
                            BasicText(tooltipText, style = TextStyle(color = palette.text, fontFamily = OutfitFontFamily, fontSize = 13.sp))
                        }
                    },
                    state = rememberTooltipState(),
                ) {
                Box(
                    modifier = Modifier.fillMaxWidth().height(52.dp).testTag("navigation-${item.route}")
                        .clip(shape)
                        .background(if (christmas) Brush.verticalGradient(when {
                            !item.enabled -> listOf(palette.surface, palette.canvas)
                            isSelected -> listOf(palette.actionHover, palette.action)
                            else -> listOf(palette.raised, palette.surface)
                        })
                            else if (!item.enabled) Brush.linearGradient(listOf(Color(0xFF252525), Color(0xFF252525)))
                            else if (isSelected) Brush.linearGradient(listOf(palette.action, palette.action))
                            else Brush.linearGradient(listOf(palette.raised, palette.raised)))
                        .border(1.dp, if (!item.enabled && christmas) palette.line else if (!item.enabled) Color(0xFF5A5C57)
                            else if (isSelected) palette.action else palette.actionRing, shape)
                        .clickable(enabled = item.enabled || onUnavailableClick != null, role = Role.Tab, onClick = {
                            if (item.enabled) onNavigate(item.route) else onUnavailableClick?.invoke(item)
                        })
                        .semantics {
                            contentDescription = item.label; selected = isSelected
                            if (!item.enabled) {
                                disabled()
                                stateDescription = item.unavailableReason ?: lockedDescription
                            }
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    RadioNavigationSymbol(item.icon, Modifier.size(24.dp),
                        if (!item.enabled) palette.muted else if (isSelected) Color(0xFF15130E) else palette.action)
                }
                }
            }
        }
    }
}

/** Gemeinsame 24er-Geometrie für die fünf Ziele der Android-Navigation. */
@Composable
fun RadioNavigationSymbol(icon: RadioNavigationIcon, modifier: Modifier = Modifier.size(18.dp), tint: Color = LocalRadioPalette.current.action) {
    val resource = when (icon) {
        RadioNavigationIcon.START -> R.drawable.ic_navigation_start
        RadioNavigationIcon.TEAM -> R.drawable.ic_navigation_team
        RadioNavigationIcon.WISHBOX -> R.drawable.ic_navigation_wishbox
        RadioNavigationIcon.SCHEDULE -> R.drawable.ic_navigation_schedule
        RadioNavigationIcon.HISTORY -> R.drawable.ic_navigation_history
        RadioNavigationIcon.CHARTS -> R.drawable.ic_navigation_charts
        RadioNavigationIcon.LOCK -> R.drawable.ic_player_lock
    }
    Image(painterResource(resource), contentDescription = null, modifier = modifier, colorFilter = ColorFilter.tint(tint))
}
