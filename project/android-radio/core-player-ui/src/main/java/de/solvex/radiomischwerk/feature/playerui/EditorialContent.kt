package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.*
import de.solvex.radiomischwerk.model.*

@Composable
internal fun EditorialText(content: RichContent, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        content.blocks.forEach { block ->
            block.items.forEachIndexed { index, runs ->
                if (block.type == "paragraph" && runs.all { it.text.isBlank() }) return@forEachIndexed
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (block.type != "paragraph") Text(if (block.type == "orderedList") "${index + 1}." else "•",
                        color = LocalRadioPalette.current.muted, fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 24.sp)
                    Text(buildAnnotatedString { runs.forEach { run ->
                        withStyle(SpanStyle(fontWeight = if (run.strong) FontWeight.Bold else FontWeight.Normal,
                            fontStyle = if (run.em) FontStyle.Italic else FontStyle.Normal)) { append(run.text) }
                    } }, modifier = Modifier.weight(1f), color = LocalRadioPalette.current.muted,
                        fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 24.sp)
                }
            }
        }
    }
}
