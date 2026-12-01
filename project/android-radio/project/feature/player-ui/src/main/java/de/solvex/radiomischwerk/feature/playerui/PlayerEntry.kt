package de.solvex.radiomischwerk.feature.playerui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.Composable
import androidx.compose.runtime.movableContentOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarDuration
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.platform.testTag
import de.solvex.radiomischwerk.design.LocalRadioPalette
import de.solvex.radiomischwerk.design.OutfitFontFamily
import de.solvex.radiomischwerk.design.RadioIconNavigation
import de.solvex.radiomischwerk.design.RadioBrandHeader
import de.solvex.radiomischwerk.design.RadioNavigationIcon
import de.solvex.radiomischwerk.design.RadioNavigationItem
import de.solvex.radiomischwerk.model.PlayerDisplayStatus
import de.solvex.radiomischwerk.model.PlayerUiModel
import de.solvex.radiomischwerk.model.PlaybackErrorCause
import de.solvex.radiomischwerk.model.WishboxFreshness
import de.solvex.radiomischwerk.model.WishStatus
import de.solvex.radiomischwerk.model.WishboxStatus
import de.solvex.radiomischwerk.model.RadioPage
import de.solvex.radiomischwerk.model.RadioPageAccess

/**
 * App-Gerüst der Smartphone-App: Kopf, Player, Seiteninhalt und untere Navigation.
 * Startseite und Historie liegen hier, alle weiteren Seiten liefert [pageContent].
 */
@Composable
fun PlayerEntry(
    ui: PlayerUiModel,
    onTogglePlayback: () -> Unit,
    broadcastStatus: WishboxStatus? = null,
    wishStatus: WishStatus? = null,
    wishText: String? = null,
    currentPage: RadioPage = RadioPage.START,
    onNavigate: (RadioPage) -> Unit = {},
    pageContent: (@Composable () -> Unit)? = null,
    chartsVisible: Boolean = false,
    pageTexts: Map<String, de.solvex.radiomischwerk.model.PublicPageContent> = emptyMap(),
    windowInsets: WindowInsets = WindowInsets.systemBars,
    onSetSleepTimer: (Int?, Boolean) -> Unit = { _, _ -> },
    onBrandTap: ((Boolean) -> Unit)? = null,
    headerActions: (@Composable () -> Unit)? = null,
    christmas: Boolean = false,
) {
    val palette = LocalRadioPalette.current
    val pageState = rememberSaveableStateHolder()
    val wishClosedMessage = stringResource(R.string.player_wishbox_closed_feedback)
    val wishUnknownMessage = stringResource(R.string.player_wishbox_unknown_feedback)
    val wishStaleMessage = stringResource(R.string.player_wishbox_stale_feedback)
    val density = LocalDensity.current
    val feedbackHost = remember { SnackbarHostState() }
    val feedbackScope = rememberCoroutineScope()
    var feedbackJob by remember { mutableStateOf<Job?>(null) }
    var navigationHeight by remember { mutableStateOf(68.dp) }
    fun showFeedback(message: String) {
        feedbackJob?.cancel()
        feedbackJob = feedbackScope.launch { feedbackHost.showSnackbar(message, duration = SnackbarDuration.Short) }
    }
    fun wishLockMessage(): String = when {
        broadcastStatus == null -> wishUnknownMessage
        !WishboxFreshness.isFresh(broadcastStatus.updatedAtEpochMillis, System.currentTimeMillis()) -> wishStaleMessage
        else -> wishClosedMessage
    }
    val errorMessage = when (ui.errorCause) {
        PlaybackErrorCause.CONNECTION_TIMEOUT -> stringResource(R.string.player_error_connection_timeout)
        PlaybackErrorCause.NETWORK_LOST -> stringResource(R.string.player_error_network_lost)
        PlaybackErrorCause.STREAM_FAILURE -> stringResource(R.string.player_error_stream_failure)
        null -> null
    }
    val presence = de.solvex.radiomischwerk.model.broadcastPresence(broadcastStatus, System.currentTimeMillis(), ui.autoDjUpdatedAtEpochMillis)
    val stationTopic = presence.topic ?: stringResource(R.string.player_heading_default)
    val moderationLine = when (presence.mode) {
        de.solvex.radiomischwerk.model.BroadcastMode.LIVE -> presence.moderator?.let { stringResource(R.string.player_moderated_by, it) }
            ?: stringResource(R.string.player_moderated_live)
        de.solvex.radiomischwerk.model.BroadcastMode.AUTODJ -> stringResource(R.string.player_moderated_autodj)
        de.solvex.radiomischwerk.model.BroadcastMode.UNKNOWN -> stringResource(R.string.player_station_mode_unknown)
    }
    val playEnabled = ui.displayStatus != PlayerDisplayStatus.SENDEPAUSE
    val wishboxEnabled = WishboxFreshness.isOpen(broadcastStatus, System.currentTimeMillis())
    // Charts prüft die App-Verdrahtung; hier zählt nur die zeitkritische Wunschbox-Sperre.
    val effectivePage = RadioPageAccess.resolve(currentPage, wishboxOpen = wishboxEnabled, chartsVisible = true)

    val navigationItems = listOf(
        RadioNavigationItem(RadioPage.START.key, stringResource(R.string.player_navigation_start), RadioNavigationIcon.START),
        RadioNavigationItem(RadioPage.TEAM.key, stringResource(R.string.player_navigation_team), RadioNavigationIcon.TEAM),
        RadioNavigationItem(RadioPage.WISHBOX.key, stringResource(R.string.player_wishbox),
            if (wishboxEnabled) RadioNavigationIcon.WISHBOX else RadioNavigationIcon.LOCK, enabled = wishboxEnabled,
            unavailableReason = if (wishboxEnabled) null else wishLockMessage()),
        RadioNavigationItem(RadioPage.SCHEDULE.key, stringResource(R.string.player_schedule), RadioNavigationIcon.SCHEDULE),
        RadioNavigationItem(RadioPage.HISTORY.key, stringResource(R.string.player_navigation_history), RadioNavigationIcon.HISTORY),
    )
    val backdrop = if (christmas) {
        Modifier.background(Brush.verticalGradient(listOf(palette.canvas, palette.surface)))
    } else {
        Modifier.background(palette.canvas)
    }
    BoxWithConstraints(Modifier.fillMaxSize().then(backdrop), contentAlignment = Alignment.TopCenter) {
        if (christmas) ChristmasSnowfall(Modifier.matchParentSize())
        val shortLandscape = maxWidth > maxHeight && maxHeight < 520.dp
        val contentGap = de.solvex.radiomischwerk.design.RadioPageLayout.contentGap(maxWidth, maxHeight)
        Column(Modifier.widthIn(max = 840.dp).fillMaxSize().windowInsetsPadding(windowInsets)
            .padding(start = 12.dp, end = 12.dp, top = 12.dp).testTag("player-content-frame")) {
            val centeredPage = Modifier.align(Alignment.CenterHorizontally).widthIn(max = 816.dp).fillMaxWidth()
            RadioBrandHeader(centeredPage.padding(bottom = if (shortLandscape) 8.dp else 16.dp), compact = shortLandscape,
                onBrandTap = onBrandTap, actions = headerActions)
            val feedback: @Composable () -> Unit = {
            if (ui.showNotificationPermissionHint) {
                Text(stringResource(R.string.player_notifications_unavailable),
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                    color = palette.muted, fontFamily = OutfitFontFamily, fontSize = 14.sp)
            }
            if (ui.displayStatus == PlayerDisplayStatus.STREAMFEHLER && errorMessage != null) {
                Column(Modifier.padding(horizontal = 10.dp, vertical = 4.dp)) {
                    Text(errorMessage, color = palette.warning, fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 23.sp)
                    androidx.compose.material3.TextButton(onClick = onTogglePlayback, modifier = Modifier.testTag("player-retry")) {
                        Text(stringResource(R.string.player_retry), color = palette.action, fontFamily = OutfitFontFamily)
                    }
                }
            }
            }
            val player: @Composable () -> Unit = {
                Column(Modifier.fillMaxWidth()) {
            val mode = rememberPlayerHaloMode(ui.displayStatus == PlayerDisplayStatus.LIVE)
            if (christmas) {
                var informationOpen by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
                ChristmasPlayer(ui, enabled = playEnabled, mode = mode, shortLandscape = shortLandscape, onTransport = onTogglePlayback, onSetTimer = onSetSleepTimer,
                    onInformation = { informationOpen = true })
                PlayerWishSummary(wishStatus, wishText)
                if (informationOpen) CompactPlayerInformation(ui, stationTopic, moderationLine) { informationOpen = false }
            } else PlayerCard(mode = mode, modifier = Modifier.fillMaxWidth()) {
                RadioPlayerDeck(
                    ui = ui, topic = stationTopic, moderationLine = moderationLine, broadcastStatus = broadcastStatus,
                    wishStatus = wishStatus, wishText = wishText,
                    playEnabled = playEnabled, onTogglePlayback = onTogglePlayback, shortLandscape = shortLandscape, feedback = feedback,
                    onSetSleepTimer = onSetSleepTimer,
                )
            }
            if (christmas || !shortLandscape) feedback()
                }
            }
            val body: @Composable () -> Unit = {
            Box(Modifier.fillMaxSize().padding(top = if (shortLandscape) 0.dp else contentGap).testTag("navigation-content")) {
                when (effectivePage) {
                    RadioPage.START -> pageState.SaveableStateProvider(RadioPage.START.key) {
                        BoxWithConstraints(Modifier.fillMaxSize()) {
                            val remainingHeight = maxHeight
                            val density = androidx.compose.ui.platform.LocalDensity.current
                            val chartHeight = remember { androidx.compose.runtime.mutableStateOf(72.dp) }
                            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).heightIn(min = remainingHeight)) {
                                if (chartsVisible) HomepageChartsLink(
                                    onClick = { onNavigate(RadioPage.CHARTS) },
                                    modifier = Modifier.onSizeChanged { chartHeight.value = with(density) { it.height.toDp() } }
                                        .padding(bottom = 16.dp))
                                HomepageHero(Modifier, pageTexts[RadioPage.START.key],
                                    (remainingHeight - (if (chartsVisible) chartHeight.value else 0.dp)).coerceAtLeast(0.dp), christmas)
                            }
                        }
                    }
                    RadioPage.HISTORY -> pageState.SaveableStateProvider(RadioPage.HISTORY.key) { TrackHistoryList(ui.history, pageText = pageTexts[RadioPage.HISTORY.key]) }
                    else -> pageContent?.invoke()
                }
            }
            }
            val currentBody by rememberUpdatedState(body)
            // Beim Wechsel der Anordnung im Querformat bleiben Scrollposition und Sendeplantag erhalten.
            val movableBody = remember { movableContentOf { currentBody() } }
            if (shortLandscape) {
                Row(Modifier.fillMaxWidth().weight(1f), horizontalArrangement = Arrangement.spacedBy(contentGap)) {
                    Box(Modifier.weight(1f)) { player() }
                    Box(Modifier.weight(1f).fillMaxSize()) { movableBody() }
                }
            } else {
                player()
                Box(centeredPage.weight(1f)) { movableBody() }
            }
            RadioIconNavigation(navigationItems, RadioPageAccess.navigationSelection(effectivePage).key,
                { key ->
                    val route = RadioPage.fromKey(key) ?: return@RadioIconNavigation
                    // Ein zwischenzeitlich abgelaufener Öffnungsstatus gibt die Seite auch beim Tippen nicht frei.
                    if (!RadioPageAccess.isAvailable(route, WishboxFreshness.isOpen(broadcastStatus, System.currentTimeMillis()), chartsVisible = true)) {
                        showFeedback(wishLockMessage())
                    } else {
                        feedbackJob?.cancel()
                        feedbackHost.currentSnackbarData?.dismiss()
                        onNavigate(route)
                    }
                },
                centeredPage.onSizeChanged { navigationHeight = with(density) { it.height.toDp() } }.padding(top = if (christmas) 0.dp else 8.dp, bottom = 8.dp),
                onUnavailableClick = { showFeedback(wishLockMessage()) })
        }
        SnackbarHost(feedbackHost, Modifier.align(Alignment.BottomCenter).widthIn(max = 840.dp).fillMaxWidth()
            .padding(start = 20.dp, end = 20.dp,
                bottom = navigationHeight + with(density) { windowInsets.getBottom(this).toDp() } + 8.dp)) { data ->
            val shape = RoundedCornerShape(12.dp)
            // Eine passive Einblendung fängt keine Berührungen für darunterliegende Listenaktionen ab.
            Box(Modifier.fillMaxWidth().clip(shape).background(palette.raised).border(1.dp, palette.actionRing, shape)
                .padding(horizontal = 16.dp, vertical = 14.dp).testTag("navigation-feedback")
                .semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
                Text(data.visuals.message, color = palette.text, fontFamily = OutfitFontFamily, fontSize = 16.sp, lineHeight = 23.sp)
            }
        }
    }
}
