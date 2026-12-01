package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil3.compose.AsyncImage
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import de.solvex.radiomischwerk.design.FrauncesFontFamily
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.model.PublicTeamMember
import de.solvex.radiomischwerk.model.PublicRadioRepository

/** Öffentliche Porträts schon auf der Startseite in den gemeinsamen Bildcache laden. */
@Composable
fun PreloadPublicTeamImages(repository: PublicRadioRepository) {
    val state by repository.team.collectAsState()
    val photos = state.data?.profiles.orEmpty().map { it.photo }.filter(String::isNotBlank).distinct()
    val context = LocalContext.current.applicationContext
    DisposableEffect(context, photos) {
        val loader = SingletonImageLoader.get(context)
        val requests = photos.map { photo -> loader.enqueue(ImageRequest.Builder(context).data(photo).size(720, 480).build()) }
        onDispose { requests.forEach { it.dispose() } }
    }
}

@Composable
internal fun RadioTeamContent(members: List<PublicTeamMember>) {
    var selectedId by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(members.map { it.id }) {
        if (members.none { it.id == selectedId }) selectedId = null
    }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth < 350.dp || androidx.compose.ui.platform.LocalDensity.current.fontScale > 1.4f) 1 else if (members.size <= 2) 2 else (maxWidth / 230.dp).toInt().coerceAtLeast(2)
        val cardWidth = ((maxWidth - 14.dp * (columns - 1)) / columns).coerceAtMost(if (members.size <= 2) 360.dp else 240.dp)
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            members.chunked(columns).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    row.forEach { member ->
                        TeamCard(member, Modifier.width(cardWidth)) { selectedId = member.id }
                    }
                }
            }
        }
    }
    members.firstOrNull { it.id == selectedId }?.let { member ->
        TeamProfile(member) { selectedId = null }
    }
}

@Composable
private fun TeamCard(member: PublicTeamMember, modifier: Modifier, onClick: () -> Unit) {
    val palette = LocalRadioPalette.current
    val action = stringResource(R.string.team_profile_view)
    Surface(modifier.clickable(role = Role.Button, onClickLabel = action, onClick = onClick),
        color = palette.surface, shape = RoundedCornerShape(15.dp), border = BorderStroke(1.dp, palette.action.copy(alpha = .32f))) {
        Column {
            Portrait(member, Modifier.fillMaxWidth().aspectRatio(1f), ContentScale.Fit)
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Text(member.functions.joinToString(" · "), color = palette.action,
                    fontFamily = OutfitFontFamily, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, lineHeight = 20.sp)
                Text(member.nick, color = palette.text, fontFamily = FrauncesFontFamily,
                    fontWeight = FontWeight.SemiBold, fontSize = 23.sp, lineHeight = 27.sp)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(action, color = palette.text, fontFamily = OutfitFontFamily, fontSize = 16.sp)
                    Text("→", color = palette.action, fontSize = 22.sp)
                }
            }
        }
    }
}

@Composable
private fun Portrait(member: PublicTeamMember, modifier: Modifier, scale: ContentScale) {
    val fallback = when (member.gender) {
        "female" -> R.drawable.team_profile_female
        "male" -> R.drawable.team_profile_male
        else -> R.drawable.team_profile_placeholder
    }
    AsyncImage(model = member.photo.takeIf(String::isNotBlank) ?: fallback, contentDescription = null,
        placeholder = painterResource(fallback), error = painterResource(fallback),
        contentScale = scale, modifier = modifier.testTag("team-portrait-${member.id}").background(LocalRadioPalette.current.surface))
}

@Composable
private fun TeamProfile(member: PublicTeamMember, onDismiss: () -> Unit) {
    val palette = LocalRadioPalette.current
    de.solvex.radiomischwerk.design.RadioContentDialog(member.nick, stringResource(R.string.team_profile_close), onDismiss,
        modifier = Modifier.testTag("team-profile-dialog")) {
        Portrait(member, Modifier.fillMaxWidth().heightIn(max = 250.dp).aspectRatio(1.5f), ContentScale.Fit)
        Text(member.functions.joinToString(" · "), color = palette.action, fontFamily = OutfitFontFamily,
            fontSize = 14.sp, lineHeight = 20.sp)
        ProfileSection(stringResource(R.string.team_profile_about), member.about, member.aboutContent)
        ProfileSection(stringResource(R.string.team_profile_music), member.music, member.musicContent)
    }
}

@Composable
private fun ProfileSection(title: String, value: String, content: de.solvex.radiomischwerk.model.RichContent?) {
    val formatted = content ?: de.solvex.radiomischwerk.model.RichContent.fromPlain(value)
    if (formatted.plain.isBlank()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, color = LocalRadioPalette.current.action, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
        EditorialText(formatted)
    }
}
