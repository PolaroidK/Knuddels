package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.*
import de.solvex.radiomischwerk.model.*

@Composable
internal fun PlayerWishSummary(status: WishStatus?, text: String?) {
    val current = status?.withDeliveryTimeout(System.currentTimeMillis()) ?: return
    if (current.state == WishState.DONE || current.state == WishState.DISCARDED) return
    val workshop = LocalPlayerVinylAnchor.current
    DisposableEffect(workshop) { onDispose { workshop?.remove("wish") } }
    var details by remember { mutableStateOf(false) }
    val palette = LocalRadioPalette.current
    val progress = when (current.state) {
        WishState.PENDING -> stringResource(R.string.player_wish_transmitting)
        WishState.RECEIVED -> stringResource(R.string.player_wish_arrived)
        WishState.QUEUED -> current.position?.let { stringResource(R.string.player_wish_short_position, it) }
            ?: stringResource(R.string.player_wish_in_list)
        WishState.PREPARING -> stringResource(R.string.player_wish_preparing)
        WishState.PLAYING -> stringResource(R.string.player_wish_playing)
        else -> return
    }
    TextButton(onClick = { details = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp).onGloballyPositioned { workshop?.reserve("wish", it) }.testTag("player-own-wish")) {
        Text(stringResource(R.string.player_wish_summary, progress), color = palette.action,
            fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold)
    }
    if (details) RadioDetailsDialog(stringResource(R.string.player_wish_heading), { details = false }) {
        text?.takeIf(String::isNotBlank)?.let { Text(it, color = palette.text, fontFamily = OutfitFontFamily, fontSize = 18.sp, lineHeight = 25.sp) }
        Text(progress, color = palette.action, fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 24.sp)
    }
}
