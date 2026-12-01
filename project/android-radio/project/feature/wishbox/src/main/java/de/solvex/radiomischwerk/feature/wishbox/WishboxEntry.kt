package de.solvex.radiomischwerk.feature.wishbox

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.solvex.radiomischwerk.model.WishboxFreshness
import de.solvex.radiomischwerk.data.relay.WishRelayApi
import de.solvex.radiomischwerk.data.relay.WishRelayException
import de.solvex.radiomischwerk.model.WishState
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishSubmission
import de.solvex.radiomischwerk.model.WishboxStatus
import de.solvex.radiomischwerk.feature.wishbox.R
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.FrauncesFontFamily
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioBrandHeader
import java.util.UUID
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

private const val MAX_WISH_LENGTH = 300

@Composable
fun WishboxEntry(
    api: WishRelayApi,
    onBack: () -> Unit,
    wishStatus: WishStatus? = null,
    onWishAccepted: (String, String, WishStatus) -> Unit = { _, _, _ -> },
    onWishStatusChanged: (String, WishStatus) -> Unit = { _, _ -> },
    embedded: Boolean = false,
    sharedStatus: kotlinx.coroutines.flow.StateFlow<WishboxStatus?>? = null,
    onStatusRejected: () -> Unit = {},
    pageText: de.solvex.radiomischwerk.model.PublicPageContent? = null,
    submittedWishText: String? = null,
) {
    val palette = LocalRadioPalette.current
    val sendingFeedback = stringResource(R.string.wishbox_sending_feedback)
    val noConfirmationFeedback = stringResource(R.string.wishbox_no_confirmation)
    val waitRetryFeedback = stringResource(R.string.wishbox_wait_retry)
    val notConfirmedFeedback = stringResource(R.string.wishbox_not_confirmed)
    val wishboxDisabledHint = stringResource(R.string.wishbox_disabled_hint)
    val scope = rememberCoroutineScope()
    var status by remember { mutableStateOf<WishboxStatus?>(null) }
    var statusUnavailable by remember { mutableStateOf(false) }
    var statusErrorMessage by remember { mutableStateOf<String?>(null) }
    var localReceipt by remember { mutableStateOf<Pair<String, WishStatus>?>(null) }
    var text by rememberSaveable { mutableStateOf("") }
    var displayName by rememberSaveable { mutableStateOf("") }
    var submissionId by rememberSaveable { mutableStateOf<String?>(null) }
    // Der Versandjob gehört zur aktuellen Oberfläche; ein gespeichertes busy würde die Rückkehr verriegeln.
    var busy by remember { mutableStateOf(false) }
    var feedback by rememberSaveable { mutableStateOf<String?>(null) }
    var feedbackIsError by rememberSaveable { mutableStateOf(false) }
    var retryAfter by rememberSaveable { mutableLongStateOf(0L) }
    LaunchedEffect(Unit) {
        if (submissionId != null && feedback == sendingFeedback) {
            feedback = noConfirmationFeedback
            feedbackIsError = true
        }
    }

    LaunchedEffect(api, sharedStatus) {
        (sharedStatus ?: api.observeStatus()).collect { current ->
            status = current
            statusUnavailable = current == null
            statusErrorMessage = null
        }
    }
    LaunchedEffect(status) {
        val current = status ?: return@LaunchedEffect
        delay(WishboxFreshness.remainingMillis(current.updatedAtEpochMillis, System.currentTimeMillis()))
        if (status == current) {
            status = null
            statusUnavailable = true
            statusErrorMessage = null
        }
    }
    LaunchedEffect(retryAfter) {
        while (retryAfter > 0) {
            delay(1_000)
            retryAfter = (retryAfter - 1).coerceAtLeast(0)
        }
    }
    BoxWithConstraints(Modifier.fillMaxSize()) {
    val viewportHeight = maxHeight
    val pageModifier = if (embedded) {
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).heightIn(min = viewportHeight)
            .padding(bottom = if (de.solvex.radiomischwerk.design.LocalRadioChristmas.current) 0.dp else 16.dp)
    } else {
        Modifier.fillMaxSize().background(palette.canvas).windowInsetsPadding(WindowInsets.safeDrawing)
            .verticalScroll(rememberScrollState()).heightIn(min = viewportHeight).padding(horizontal = 24.dp, vertical = 16.dp)
    }
    Column(modifier = pageModifier) {
      if (!embedded) RadioBrandHeader(modifier = Modifier.padding(bottom = 20.dp))
      ProvideTextStyle(value = TextStyle(fontFamily = OutfitFontFamily)) {
      Column(
        modifier = if (embedded) Modifier.fillMaxWidth() else Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(palette.surface)
            .border(1.dp, palette.line, RoundedCornerShape(16.dp)).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        de.solvex.radiomischwerk.design.RadioPageIntroduction(
            if (de.solvex.radiomischwerk.design.LocalRadioChristmas.current) stringResource(R.string.wishbox_christmas_title)
            else pageText?.heading ?: stringResource(R.string.wishbox_title),
            "", festive = true,
            centerHeading = de.solvex.radiomischwerk.design.LocalRadioChristmas.current)
        status?.let { current ->
            if (!current.wishboxOpen) {
                Text(
                    stringResource(R.string.wishbox_disabled),
                    color = palette.warning,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(stringResource(R.string.wishbox_disabled_hint), color = palette.muted, fontSize = 14.sp)
            } else if (current.onAir) {
                val detail = current.moderatorNick?.takeIf(String::isNotBlank)
                    ?: current.topic?.takeIf(String::isNotBlank)
                    ?: stringResource(R.string.wishbox_live)
                Text(stringResource(R.string.wishbox_on_air, detail), color = palette.muted, fontSize = 14.sp)
            }
        }
        if (statusUnavailable) {
            Text(
                statusErrorMessage ?: stringResource(R.string.wishbox_status_unavailable),
                color = palette.muted,
                fontSize = 14.sp,
            )
        }

        Text(stringResource(R.string.wishbox_field_label), color = palette.text, fontSize = 14.sp, fontWeight = FontWeight.Medium)
        OutlinedTextField(
            value = text,
            onValueChange = { value ->
                text = value.replace(Regex("[\\r\\n]+"), " ").take(MAX_WISH_LENGTH)
                if (submissionId != null && feedbackIsError) submissionId = null
            },
            modifier = Modifier.fillMaxWidth(),
            enabled = status?.wishboxOpen == true && !busy,
            minLines = 3,
            maxLines = 6,
            placeholder = { Text(stringResource(R.string.wishbox_placeholder), color = palette.muted) },
            textStyle = TextStyle(color = palette.text, fontFamily = OutfitFontFamily, fontSize = 16.sp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedTextColor = palette.text,
                unfocusedTextColor = palette.text,
                disabledTextColor = palette.text,
                focusedContainerColor = palette.input,
                unfocusedContainerColor = palette.input,
                disabledContainerColor = palette.input,
                cursorColor = palette.action,
                focusedBorderColor = palette.actionRing,
                unfocusedBorderColor = palette.line,
                disabledBorderColor = palette.line,
            ),
            supportingText = {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(stringResource(R.string.wishbox_rules), color = palette.muted)
                    Text(stringResource(R.string.wishbox_counter, text.length), color = palette.muted)
                }
            },
            shape = RoundedCornerShape(8.dp),
        )
        OutlinedTextField(
                value = displayName,
                onValueChange = { displayName = it.take(50) },
                modifier = Modifier.fillMaxWidth(),
                enabled = status?.wishboxOpen == true && !busy,
                singleLine = true,
                label = { Text(stringResource(R.string.wishbox_name)) },
                shape = RoundedCornerShape(8.dp),
        )

        Button(
            onClick = {
                val existingId = submissionId
                val id = existingId ?: UUID.randomUUID().toString().replace("-", "")
                submissionId = id
                busy = true
                feedback = sendingFeedback
                feedbackIsError = false
                val submission = WishSubmission(
                    submissionId = id,
                    text = text.trim(),
                    displayName = displayName.trim().takeIf(String::isNotEmpty),
                )
                scope.launch {
                    val receipt = withTimeoutOrNull(15_000) { runCatching { api.submitWish(submission) } }
                    busy = false
                    if (receipt == null) {
                        feedback = noConfirmationFeedback
                        feedbackIsError = true
                    } else receipt.onSuccess { result ->
                        if (result.accepted) {
                            localReceipt = text.trim() to result.status
                            onWishAccepted(id, text.trim(), result.status)
                            feedback = result.message
                            feedbackIsError = result.status.state == WishState.DISCARDED
                            onWishStatusChanged(id, result.status)
                            submissionId = null
                            text = ""
                            displayName = ""
                            launch {
                                delay(5_000)
                                if (feedback == result.message) feedback = null
                            }
                        } else {
                            feedback = result.message
                            feedbackIsError = true
                        }
                    }.onFailure { error ->
                        feedbackIsError = true
                        if (error is WishRelayException && error.code == WishRelayException.Code.RATE_LIMITED) {
                            retryAfter = error.retryAfterSeconds ?: 30
                            feedback = error.message ?: waitRetryFeedback
                        } else if (error is WishRelayException && error.code == WishRelayException.Code.CLOSED) {
                            status = status?.copy(wishboxOpen = false)
                            onStatusRejected()
                            feedback = error.message ?: wishboxDisabledHint
                        } else {
                            feedback = error.message ?: notConfirmedFeedback
                        }
                    }
                }
            },
            enabled = !busy && retryAfter == 0L && status?.wishboxOpen == true && text.trim().isNotEmpty() &&
                !WishTextValidator.containsLink(text) && (!WishboxSettings.displayNameRequired || displayName.isNotBlank()),
            modifier = Modifier.fillMaxWidth().sizeIn(minHeight = 52.dp),
            shape = RoundedCornerShape(8.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = palette.action,
                contentColor = palette.controlIcon,
                disabledContainerColor = palette.action.copy(alpha = 0.6f),
                disabledContentColor = palette.controlIcon.copy(alpha = 0.9f),
            ),
        ) {
            Text(
                when {
                    busy -> stringResource(R.string.wishbox_sending)
                    retryAfter > 0 -> stringResource(R.string.wishbox_wait, retryAfter)
                    submissionId != null && feedbackIsError -> stringResource(R.string.wishbox_retry)
                    else -> stringResource(R.string.wishbox_send)
                },
            )
        }

        if (text.isNotBlank() && WishTextValidator.containsLink(text)) {
            Text(stringResource(R.string.wishbox_no_links), color = palette.warning, fontSize = 14.sp)
        }
        feedback?.let {
            Text(
                it,
                modifier = Modifier.fillMaxWidth().semantics {
                    liveRegion = if (feedbackIsError) LiveRegionMode.Assertive else LiveRegionMode.Polite
                }.background(if (feedbackIsError) palette.warningSurface else palette.raised, RoundedCornerShape(8.dp)).padding(12.dp),
                color = if (feedbackIsError) palette.warning else palette.text,
                fontSize = 14.sp,
            )
        }
        if (wishStatus != null) WishReceiptPanel(wishStatus, submittedWishText)
        else localReceipt?.let { WishReceiptPanel(it.second, it.first) }

        if (!embedded) {
            TextButton(onClick = onBack, modifier = Modifier.fillMaxWidth().sizeIn(minHeight = 48.dp)) {
                Text(stringResource(R.string.wishbox_back), color = palette.text)
            }
        }
      }
      }
      if (de.solvex.radiomischwerk.design.LocalRadioChristmas.current) Spacer(Modifier.weight(1f))
      de.solvex.radiomischwerk.design.RadioPageWinterDecoration()
    }
    }
}
