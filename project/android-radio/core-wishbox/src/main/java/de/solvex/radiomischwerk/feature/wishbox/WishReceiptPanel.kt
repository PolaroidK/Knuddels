package de.solvex.radiomischwerk.feature.wishbox

import androidx.compose.foundation.layout.*
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.*
import de.solvex.radiomischwerk.model.*

@Composable
internal fun WishReceiptPanel(status: WishStatus, submittedText: String?) {
    val current = status.withDeliveryTimeout(System.currentTimeMillis())
    val palette = LocalRadioPalette.current
    val message = stringResource(when (current.state) {
        WishState.PENDING -> R.string.wish_status_pending
        WishState.RECEIVED -> R.string.wish_status_received
        WishState.QUEUED -> if (current.position != null) R.string.wish_status_queued_position else R.string.wish_status_queued
        WishState.PREPARING -> R.string.wish_status_preparing
        WishState.PLAYING -> R.string.wish_status_playing
        WishState.DONE -> R.string.wish_status_done
        WishState.DISCARDED -> R.string.wish_status_discarded
    }, current.position ?: 0)
    Column(Modifier.fillMaxWidth().testTag("wish-receipt"), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        HorizontalDivider(color = palette.line)
        Text(stringResource(R.string.wish_receipt_heading), color = palette.text, fontFamily = OutfitFontFamily,
            fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
        submittedText?.takeIf(String::isNotBlank)?.let {
            Text(it, color = palette.text, fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 23.sp)
        }
        if (current.state in setOf(WishState.QUEUED, WishState.PREPARING, WishState.PLAYING, WishState.DONE))
            Text(stringResource(R.string.wish_receipt_arrived_confirmed), color = palette.muted, fontFamily = OutfitFontFamily, fontSize = 14.sp, lineHeight = 20.sp)
        Text(message, color = if (current.state == WishState.DISCARDED) palette.warning else palette.action,
            fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.Medium)
    }
}
