package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.ui.layout.SubcomposeLayout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.layout.height
import de.solvex.radiomischwerk.model.PublicPageContent
import androidx.compose.foundation.Image
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.FrauncesFontFamily
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioNavigationIcon
import de.solvex.radiomischwerk.design.RadioNavigationSymbol

@Composable
internal fun HomepageChartsLink(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val palette = LocalRadioPalette.current
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.fillMaxWidth().heightIn(min = 52.dp).testTag("homepage-charts-link"),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, palette.actionRing),
        colors = ButtonDefaults.outlinedButtonColors(containerColor = palette.surface, contentColor = palette.action),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
    ) {
        RadioNavigationSymbol(RadioNavigationIcon.CHARTS, Modifier.size(24.dp))
        Spacer(Modifier.width(12.dp))
        Text(stringResource(R.string.player_navigation_charts), fontFamily = OutfitFontFamily,
            fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
internal fun HomepageHero(modifier: Modifier = Modifier, pageText: PublicPageContent? = null, availableHeight: Dp = 340.dp, christmas: Boolean = false) {
    val palette = LocalRadioPalette.current
    val headline = pageText?.heading ?: stringResource(R.string.homepage_headline_first) + " " + stringResource(R.string.homepage_headline_second)
    val intro = pageText?.intro ?: stringResource(R.string.homepage_description)
    // Texte behalten ihre natürliche Höhe. Freien Platz um die Bühne ausgleichen;
    // lange Inhalte vergrößern weiterhin den gemeinsamen Scrollbereich.
    SubcomposeLayout(modifier.fillMaxWidth().testTag("homepage-hero")) { constraints ->
        val width = constraints.maxWidth
        val childConstraints = Constraints(maxWidth = width)
        val copy = subcompose("copy") {
            Column(Modifier.fillMaxWidth().testTag("homepage-copy")) {
                Text(headline, modifier = Modifier.fillMaxWidth(), color = palette.text, fontFamily = FrauncesFontFamily,
                    fontSize = if (width.toDp() < 380.dp) 28.sp else 34.sp,
                    lineHeight = if (width.toDp() < 380.dp) 32.sp else 38.sp,
                    fontWeight = FontWeight.Bold)
                if (intro.isNotBlank()) Text(intro, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), color = palette.muted,
                    fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 24.sp)
            }
        }.single().measure(childConstraints)
        val welcome = subcompose("welcome") {
            Column(Modifier.fillMaxWidth().testTag("homepage-welcome")) {
                if (pageText?.welcomeHeading?.isNotBlank() == true) Text(pageText.welcomeHeading,
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 8.dp), color = palette.text,
                    fontFamily = FrauncesFontFamily, fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.SemiBold)
                pageText?.welcomeContent?.takeIf { it.plain.isNotBlank() }?.let { EditorialText(it) }
            }
        }.single().measure(childConstraints)
        val gap = 12.dp.roundToPx()
        val stageAspect = if (christmas) 1200f / 675f else 1609f / 977f
        val natural = width / stageAspect
        val imageHeight = (availableHeight.roundToPx() - copy.height - welcome.height - gap).toFloat()
            .coerceAtLeast(96.dp.toPx()).coerceAtMost(natural).toInt().coerceAtLeast(1)
        val stage = subcompose("stage") {
            Box(Modifier.fillMaxSize().testTag("homepage-stage"), contentAlignment = Alignment.Center) {
                Image(painterResource(if (christmas) R.drawable.designs_weihnachten else R.drawable.homepage_stage_mobile),
                    contentDescription = null, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
            }
        }.single().measure(Constraints.fixed((imageHeight * stageAspect).toInt().coerceAtMost(width), imageHeight))
        val contentHeight = copy.height + gap + stage.height + welcome.height
        val freeSpace = (availableHeight.roundToPx() - contentHeight).coerceAtLeast(0)
        val stageTop = copy.height + gap + freeSpace / 2
        layout(width, contentHeight + freeSpace) {
            copy.placeRelative(0, 0)
            stage.placeRelative((width - stage.width) / 2, stageTop)
            welcome.placeRelative(0, stageTop + stage.height)
        }
    }
}
