package de.solvex.radiomischwerk.design

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

/** Ein gemeinsamer Rahmen; nur der Inhalt scrollt, die Schließen-Aktion bleibt erreichbar. */
@Composable
fun RadioContentDialog(
    title: String,
    closeLabel: String,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    val palette = LocalRadioPalette.current
    val headingSurface = if (LocalRadioChristmas.current) Modifier.background(palette.raised, RoundedCornerShape(8.dp))
        else Modifier.radioWorkshopMaterial()
    val maxHeight = LocalConfiguration.current.screenHeightDp.dp * .9f
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(modifier.padding(horizontal = 16.dp).widthIn(max = 560.dp).fillMaxWidth().heightIn(max = maxHeight),
            color = palette.surface, shape = RoundedCornerShape(12.dp),
            border = BorderStroke(1.dp, palette.actionRing)) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                // Der Titel gehört zum Scrollinhalt: Auch lange Profilnamen bleiben erreichbar.
                Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text(title, Modifier.fillMaxWidth().then(headingSurface).padding(12.dp).semantics { heading() }, color = palette.action,
                        fontFamily = OutfitFontFamily, fontWeight = FontWeight.SemiBold, fontSize = 22.sp, lineHeight = 28.sp)
                    content()
                }
                HorizontalDivider(color = palette.line)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = onDismiss, modifier = Modifier.heightIn(min = 48.dp),
                        colors = ButtonDefaults.textButtonColors(contentColor = palette.action)) {
                        Text(closeLabel, color = palette.action, fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 22.sp)
                    }
                }
            }
        }
    }
}
