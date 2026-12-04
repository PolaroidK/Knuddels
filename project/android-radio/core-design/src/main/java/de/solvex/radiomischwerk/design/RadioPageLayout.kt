package de.solvex.radiomischwerk.design

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** Gesamter Zwischenraum zwischen Player und Inhalt; Seiten addieren keinen oberen Außenrand. */
object RadioPageLayout {
    fun contentGap(width: Dp, height: Dp): Dp = when {
        width > height && height < 520.dp -> 24.dp
        width >= 600.dp && height >= 1000.dp -> 56.dp
        height >= 1000.dp -> 48.dp
        else -> 40.dp
    }
}
