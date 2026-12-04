package de.solvex.radiomischwerk

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.toArgb
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import de.solvex.radiomischwerk.model.PublicRadioDependencies
import de.solvex.radiomischwerk.model.WishboxFreshness
import de.solvex.radiomischwerk.model.SongRatingsDependencies
import de.solvex.radiomischwerk.model.SongRatingsState
import de.solvex.radiomischwerk.model.ChartsVisibility
import de.solvex.radiomischwerk.model.RadioPage
import de.solvex.radiomischwerk.model.RadioPageAccess
import de.solvex.radiomischwerk.model.SeasonalAppearance
import de.solvex.radiomischwerk.model.SeasonalAppearanceDependencies
import kotlinx.coroutines.flow.MutableStateFlow
import androidx.compose.runtime.remember
import de.solvex.radiomischwerk.feature.playerui.SongRatingsPage
import de.solvex.radiomischwerk.design.RadioMischWerkDesign
import de.solvex.radiomischwerk.design.RadioPalette
import de.solvex.radiomischwerk.feature.playback.PlayerViewModel
import de.solvex.radiomischwerk.feature.playerui.PlayerEntry
import de.solvex.radiomischwerk.feature.playerui.RadioNavigationPage
import de.solvex.radiomischwerk.feature.playerui.RadioNavigationPageContent
import de.solvex.radiomischwerk.feature.playerui.PreloadPublicTeamImages
import de.solvex.radiomischwerk.feature.playerui.RadioStartupHost
import de.solvex.radiomischwerk.feature.playerui.StartupPresentationOwner
import de.solvex.radiomischwerk.feature.wishbox.WishboxEntry
import de.solvex.radiomischwerk.feature.wishbox.WishboxDependencies

class MainActivity : ComponentActivity() {
    private val startupVisible = mutableStateOf(false)
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen().setOnExitAnimationListener { splash ->
            splash.remove()
            startupVisible.value = true
        }
        super.onCreate(savedInstanceState)
        volumeControlStream = android.media.AudioManager.STREAM_MUSIC
        val systemBarBackground = RadioPalette().canvas.toArgb()
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(systemBarBackground),
            navigationBarStyle = SystemBarStyle.dark(systemBarBackground),
        )
        // Die schwarze App-Fläche bietet bereits Kontrast für die hellen Systemtasten.
        window.isNavigationBarContrastEnforced = false
        setContent {
            AndroidNavigation((application as StartupPresentationOwner).startupPresentation, startupVisible.value)
        }
    }
}
@Composable
private fun AndroidNavigation(startup: de.solvex.radiomischwerk.feature.playerui.StartupPresentationState, readyToAnimate: Boolean) {
    val appContext = LocalContext.current.applicationContext
    val seasonalAppearance = (appContext as SeasonalAppearanceDependencies).seasonalAppearanceRepository
    val appearance by seasonalAppearance.appearance.collectAsState()
    val christmas = appearance == SeasonalAppearance.CHRISTMAS
    LifecycleStartEffect(seasonalAppearance) {
        seasonalAppearance.setForeground(true)
        onStopOrDispose { seasonalAppearance.setForeground(false) }
    }
    val wishboxDependencies = appContext as WishboxDependencies
    val publicRadioDataSource = (appContext as? PublicRadioDependencies)?.publicRadioRepository
    val editor: de.solvex.radiomischwerk.feature.playerui.ScheduleEditorViewModel = viewModel(factory = androidx.lifecycle.viewmodel.viewModelFactory {
        addInitializer(de.solvex.radiomischwerk.feature.playerui.ScheduleEditorViewModel::class) {
            de.solvex.radiomischwerk.feature.playerui.ScheduleEditorViewModel(
                (appContext as? de.solvex.radiomischwerk.model.ScheduleEditorDependencies)?.scheduleEditorRepository, publicRadioDataSource)
        }
    })
    val editorUi by editor.ui.collectAsState()
    val editorSession by editor.session.collectAsState()
    LifecycleStartEffect(editor) {
        editor.refreshAccess()
        onStopOrDispose { editor.background() }
    }
    val pageTexts by (publicRadioDataSource?.pages ?: remember { MutableStateFlow(emptyMap<String, de.solvex.radiomischwerk.model.PublicPageContent>()) }).collectAsState()
    val ratings = (appContext as? SongRatingsDependencies)?.songRatingsRepository
    val ratingsState by (ratings?.state ?: remember { MutableStateFlow(SongRatingsState()) }).collectAsState()
    val playerViewModel: PlayerViewModel = viewModel()
    val saveableStateHolder = rememberSaveableStateHolder()
    PlayerNotificationPermissionEffect(playerViewModel)
    val playerUi by playerViewModel.uiModel.collectAsState()
    val trackedWish by wishboxDependencies.wishStatusTracker.currentWish.collectAsState()
    val wishStatus = trackedWish?.status
    val wishText = trackedWish?.text
    val broadcastStatus by wishboxDependencies.wishStatusTracker.broadcastStatus.collectAsState()
    var route by rememberSaveable { mutableStateOf(RadioPage.START) }
    // Der Tracker gibt einen abgelaufenen Senderstatus selbst frei und löst so die Neuzusammensetzung aus.
    val wishboxOpen = WishboxFreshness.isOpen(broadcastStatus, System.currentTimeMillis())
    val chartsVisible = ratingsState.visibility == ChartsVisibility.VISIBLE
    // Eine geöffnete Chartseite bleibt bis zur bestätigten Ausblendung stehen; neu öffnen erst bei Sichtbarkeit.
    val chartsRetained = ratings != null && ratingsState.visibility != ChartsVisibility.HIDDEN
    val currentRoute = RadioPageAccess.resolve(route, wishboxOpen = wishboxOpen, chartsVisible = chartsRetained)
    LaunchedEffect(ratingsState.visibility) {
        if (route == RadioPage.CHARTS && ratingsState.visibility == ChartsVisibility.HIDDEN) route = RadioPage.START
    }
    LifecycleStartEffect(ratings) {
        ratings?.setForeground(true)
        onStopOrDispose { ratings?.setForeground(false) }
    }
    LaunchedEffect(ratings, currentRoute) { ratings?.setPageVisible(currentRoute == RadioPage.CHARTS) }
    LaunchedEffect(wishboxOpen) {
        if (!wishboxOpen && route == RadioPage.WISHBOX) route = RadioPage.START
    }
    LifecycleStartEffect(wishboxDependencies.wishStatusTracker) {
        wishboxDependencies.wishStatusTracker.start()
        onStopOrDispose { wishboxDependencies.wishStatusTracker.stop() }
    }
    LifecycleStartEffect(playerViewModel) {
        playerViewModel.onStationScreenVisibilityChanged(true)
        onStopOrDispose { playerViewModel.onStationScreenVisibilityChanged(false) }
    }
    LifecycleStartEffect(publicRadioDataSource) {
        publicRadioDataSource?.setForeground(true)
        onStopOrDispose { publicRadioDataSource?.setForeground(false) }
    }
    publicRadioDataSource?.let { PreloadPublicTeamImages(it) }

    BackHandler(enabled = currentRoute != RadioPage.START || editorUi.editing) {
        editor.back { route = RadioPage.START }
    }
    val pageContent: (@Composable () -> Unit)? = if (currentRoute == RadioPage.START || currentRoute == RadioPage.HISTORY) null else {
        {
            saveableStateHolder.SaveableStateProvider(currentRoute.key) {
                when (currentRoute) {
                    RadioPage.START, RadioPage.HISTORY -> Unit
                    RadioPage.SCHEDULE -> de.solvex.radiomischwerk.feature.playerui.ScheduleEditorPage(editor, publicRadioDataSource, pageTexts[RadioPage.SCHEDULE.key])
                    RadioPage.TEAM -> RadioNavigationPageContent(RadioNavigationPage.TEAM, publicRadioDataSource, pageTexts[RadioPage.TEAM.key])
                    RadioPage.CHARTS -> SongRatingsPage(ratingsState,
                        onRate = { id, stars -> ratings?.rate(id, stars) }, onRetry = { ratings?.retry(it) }, onRefresh = { ratings?.refresh() }, pageText = pageTexts[RadioPage.CHARTS.key])
                    RadioPage.WISHBOX -> WishboxEntry(
                        api = wishboxDependencies.wishRelayApi,
                        onBack = { route = RadioPage.START },
                        wishStatus = wishStatus,
                        submittedWishText = wishText,
                        onWishAccepted = wishboxDependencies.wishStatusTracker::accepted,
                        onWishStatusChanged = wishboxDependencies.wishStatusTracker::update,
                        embedded = true,
                        sharedStatus = wishboxDependencies.wishStatusTracker.broadcastStatus,
                        onStatusRejected = wishboxDependencies.wishStatusTracker::rejectClosed,
                        pageText = pageTexts[RadioPage.WISHBOX.key],
                    )
                }
            }
        }
    }

    RadioMischWerkDesign(christmas = christmas) {
      RadioStartupHost(startup, readyToAnimate = readyToAnimate, christmas = christmas) {
        PlayerEntry(
            ui = playerUi,
            christmas = christmas,
            broadcastStatus = broadcastStatus,
            wishStatus = wishStatus,
            wishText = wishText,
            onTogglePlayback = playerViewModel::togglePlayback,
            onSetSleepTimer = playerViewModel::setSleepTimer,
            currentPage = currentRoute,
            chartsVisible = chartsVisible,
            pageTexts = pageTexts,
            onBrandTap = editor::tapBrand,
            headerActions = if (!editorUi.unlocked && !editorSession.signedIn) null else {
                { de.solvex.radiomischwerk.feature.playerui.ScheduleEditorAccount(editor) { route = RadioPage.SCHEDULE } }
            },
            onNavigate = { requested ->
                if (RadioPageAccess.isAvailable(requested, wishboxOpen = wishboxOpen, chartsVisible = chartsVisible)) {
                    editor.leave { route = requested }
                }
            },
            pageContent = pageContent,
        )
        de.solvex.radiomischwerk.feature.playerui.ScheduleEditorDialogs(editor)
      }
    }
}
