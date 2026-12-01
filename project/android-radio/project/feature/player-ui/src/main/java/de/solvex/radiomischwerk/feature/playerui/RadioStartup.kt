package de.solvex.radiomischwerk.feature.playerui

import android.animation.ValueAnimator
import android.os.PowerManager
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.design.FrauncesFontFamily
import de.solvex.radiomischwerk.design.LocalRadioPalette

/** Prozessgebundene Darstellung: keine erneute Startanimation bei Reitern oder Activity-Neuaufbau. */
@Stable
class StartupPresentationState(initiallyComplete: Boolean = false) {
    internal var startedAtNanos: Long? = null
    internal var progress by mutableFloatStateOf(0f)
    var completed by mutableStateOf(initiallyComplete)
        private set
    fun complete() { completed = true }
}

interface StartupPresentationOwner { val startupPresentation: StartupPresentationState }

@Composable
fun RadioStartupHost(state: StartupPresentationState, motionEnabled: Boolean = rememberStartupMotionEnabled(), readyToAnimate: Boolean = true, christmas: Boolean = false, content: @Composable () -> Unit) {
    LaunchedEffect(state, state.completed, motionEnabled, readyToAnimate) {
        // Der System-Splash darf die kurze Animation beim Kaltstart nicht verdecken.
        if (!state.completed && readyToAnimate) {
            val started = state.startedAtNanos ?: withFrameNanos { it }.also { state.startedAtNanos = it }
            do {
                val elapsed = withFrameNanos { it } - started
                state.progress = (elapsed / 2_600_000_000f).coerceIn(0f, 1f)
            } while (state.progress < 1f && !state.completed)
            state.complete()
        }
    }
    Box(Modifier.fillMaxSize()) {
        // Navigation und Datenabfragen beginnen sofort unter der kurzen Markenüberblendung.
        Box(if (state.completed) Modifier else Modifier.clearAndSetSemantics {}) { content() }
        if (!state.completed) RadioStartupScene({ if (motionEnabled) state.progress else .5f }, state::complete, christmas)
    }
}

@Composable
private fun rememberStartupMotionEnabled(): Boolean {
    val context = LocalContext.current
    return remember(context) {
        ValueAnimator.areAnimatorsEnabled() && !context.getSystemService(PowerManager::class.java).isPowerSaveMode
    }
}

@Composable
internal fun RadioStartupScene(progress: () -> Float, onOpenRadio: () -> Unit, christmas: Boolean = false) {
    val palette = LocalRadioPalette.current
    val description = stringResource(R.string.startup_description)
    val open = stringResource(R.string.startup_open_radio)
    BoxWithConstraints(Modifier.fillMaxSize().testTag("startup-scene")
        .graphicsLayer { alpha = ((1f - progress()) * 2600f / 300f).coerceIn(0f, 1f) }
        .background(palette.canvas)
        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null,
            role = Role.Button, onClickLabel = open, onClick = onOpenRadio)
        .semantics { contentDescription = description }, contentAlignment = Alignment.Center) {
        val stageAspect = if (christmas) 1200f / 675f else STAGE_ASPECT
        val stageHeight = minOf(maxWidth / stageAspect, maxHeight * .50f)
        Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing),
            verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Image(painterResource(if (christmas) R.drawable.designs_weihnachten else R.drawable.homepage_stage_mobile), contentDescription = null,
                modifier = Modifier.width(stageHeight * stageAspect).height(stageHeight).testTag("startup-stage")
                    .graphicsLayer {
                        alpha = (progress() * 2600f / 300f).coerceIn(0f, 1f)
                    }, contentScale = ContentScale.Fit)
            Spacer(Modifier.height(16.dp))
            Text(stringResource(R.string.startup_tagline), color = palette.action,
                fontFamily = FrauncesFontFamily, fontWeight = FontWeight.SemiBold,
                fontSize = 29.sp, lineHeight = 35.sp, textAlign = TextAlign.Center,
                modifier = Modifier.padding(horizontal = 24.dp).graphicsLayer {
                    alpha = (progress() * 2600f / 300f).coerceIn(0f, 1f)
                })
            Spacer(Modifier.height(24.dp))
            Box(Modifier.width(52.dp).height(1.dp).background(palette.action.copy(alpha = .45f)))
        }
    }
}

private const val STAGE_ASPECT = 1609f / 977f
