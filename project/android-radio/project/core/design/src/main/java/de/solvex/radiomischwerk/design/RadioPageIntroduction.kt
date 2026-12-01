package de.solvex.radiomischwerk.design

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.core.design.R

/**
 * Gemeinsame native Hierarchie für redaktionelle Inhaltsseiten, ohne Fachlogik.
 * [festive] ergänzt im Weihnachtsmodus den Kopfschmuck der Knuddels-Dialoge.
 */
@Composable
fun RadioPageIntroduction(title: String, introduction: String, modifier: Modifier = Modifier, festive: Boolean = false, centerHeading: Boolean = false) {
    val palette = LocalRadioPalette.current
    val christmas = LocalRadioChristmas.current
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val availableWidth = maxWidth
        val wide = availableWidth >= 600.dp
        val headingSurface = if (christmas) {
            val shape = RoundedCornerShape(10.dp)
            Modifier.background(Brush.horizontalGradient(listOf(palette.raised, palette.surface)), shape)
                .border(1.dp, palette.actionRing, shape)
        } else Modifier.radioWorkshopMaterial()
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val decorated = christmas && festive
            val bowWidth = (availableWidth * 0.27f).coerceIn(86.dp, 134.dp)
            Box(Modifier.fillMaxWidth().heightIn(min = if (decorated) bowWidth * (425f / 620f) else 0.dp).then(headingSurface),
                contentAlignment = Alignment.Center) {
                if (decorated) Box(Modifier.align(Alignment.TopStart)) { RadioChristmasHeaderDecoration(availableWidth) }
                Text(title, Modifier.fillMaxWidth()
                    .padding(start = if (decorated && centerHeading) bowWidth + 8.dp else 12.dp,
                        end = if (decorated && centerHeading) bowWidth + 8.dp else 12.dp,
                        top = if (decorated && !centerHeading) bowWidth * (425f / 620f) else 14.dp, bottom = 14.dp)
                    .semantics { heading() }, color = palette.action, fontFamily = OutfitFontFamily,
                    textAlign = if (centerHeading) TextAlign.Center else TextAlign.Start,
                    fontSize = if (decorated && centerHeading && !wide) 20.sp else if (wide) 30.sp else 26.sp,
                    lineHeight = if (decorated && centerHeading && !wide) 24.sp else if (wide) 35.sp else 31.sp, fontWeight = FontWeight.SemiBold)
            }
            if (introduction.isNotBlank()) Text(introduction, Modifier.fillMaxWidth().padding(horizontal = 12.dp), color = palette.muted,
                fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 24.sp)
            HorizontalDivider(Modifier.padding(top = 4.dp, bottom = 4.dp), color = palette.line)
        }
    }
}

/** Schleife mit Kugel, Tannenzweig und Schneekante in denselben Grafiken wie Knuddels und Web. */
@Composable
private fun RadioChristmasHeaderDecoration(availableWidth: Dp) {
    val bowWidth = (availableWidth * 0.27f).coerceIn(86.dp, 134.dp)
    val firWidth = (availableWidth * 0.24f).coerceIn(76.dp, 152.dp)
    Box(Modifier.fillMaxWidth().height(bowWidth * (425f / 620f)).clip(RoundedCornerShape(topStart = 10.dp, topEnd = 10.dp))
        .testTag("christmas-header-decoration")) {
        Image(painterResource(R.drawable.xmas_snow), contentDescription = null,
            modifier = Modifier.fillMaxWidth().height(8.dp), contentScale = ContentScale.Crop, alignment = Alignment.TopStart)
        Image(painterResource(R.drawable.xmas_corner_bow), contentDescription = null,
            modifier = Modifier.align(Alignment.TopStart).width(bowWidth).testTag("christmas-header-bow"), contentScale = ContentScale.FillWidth)
        Image(painterResource(R.drawable.xmas_corner_fir), contentDescription = null,
            modifier = Modifier.align(Alignment.TopEnd).width(firWidth).testTag("christmas-header-fir"), contentScale = ContentScale.FillWidth)
    }
}

/** Der Abschluss scrollt nach dem Inhalt mit und gibt die ganze Bedienfläche frei. */
@Composable
fun RadioPageWinterDecoration() {
    if (!LocalRadioChristmas.current) return
    Box(Modifier.fillMaxWidth().padding(top = 20.dp), contentAlignment = Alignment.Center) {
        Image(
            painterResource(R.drawable.christmas_page_snow),
            contentDescription = null,
            modifier = Modifier.fillMaxWidth().aspectRatio(3f)
                .testTag("christmas-page-snow"),
            contentScale = ContentScale.Fit,
        )
    }
}
