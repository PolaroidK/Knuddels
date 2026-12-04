"use strict";
// Einstieg der Studio-Simulation: echter Renderer, isoliertes Profil, Offscreen-Fenster und synthetische IPC.
// Die Szenarien liegen fachlich gegliedert in studio-*-checks.cjs und laufen in fester Reihenfolge,
// weil sie bewusst auf dem Zustand der vorherigen Schritte aufbauen.
// --surface-only beendet nach den Oberflächenprüfungen; Vorschau und README-Aufnahme: studio-preview.cjs.
const session = require("./studio-preview-session.cjs");
session.ensureElectron(__filename);

const app = session.prepareIsolatedApp();
let win;
const watchdog = setTimeout(() => {
  console.error('Die Studio-Simulation hat ihre Laufzeitgrenze von zwei Minuten überschritten.');
  win?.destroy(); app.exit(1);
}, 120000);

const authentication = require("./studio-authentication-checks.cjs");
const contrast = require("./studio-contrast-checks.cjs");
const ramp = require("./studio-ramp-checks.cjs");
const library = require("./studio-library-checks.cjs");
const djHandover = require("./studio-dj-handover-checks.cjs");
const metadata = require("./studio-metadata-checks.cjs");
const mixpilot = require("./studio-mixpilot-checks.cjs");
const settings = require("./studio-settings-checks.cjs");
const microphone = require("./studio-microphone-checks.cjs");
const account = require("./studio-account-checks.cjs");
const topic = require("./studio-topic-checks.cjs");
const liveStart = require("./studio-live-start-checks.cjs");
const showJingles = require("./studio-show-jingle-checks.cjs");
const wishes = require("./studio-wish-checks.cjs");
const layout = require("./studio-layout-checks.cjs");

async function main() {
  const ctx = await session.openStudio();
  win = ctx.win;
  await authentication.checkStartupGate(ctx);
  const activeContrasts = await contrast.checkActiveContrasts(ctx);
  await require('./studio-surface-checks.cjs')(ctx);
  await require('./studio-live-info-checks.cjs').check({ windows: ctx.liveInfoWindows, evaluate: ctx.evaluate, delay: ctx.delay });
  await require('./studio-wish-readability-checks.cjs')(ctx);
  await require('./studio-header-button-checks.cjs')(ctx);
  if (process.argv.includes('--surface-only')) return;
  await ramp.checkDeckRamp(ctx);
  await library.checkYearAndPlaylistSorting(ctx);
  await djHandover.checkHandoverDialog(ctx);
  await djHandover.checkRepeatedHandover(ctx);
  await metadata.checkBroadcastMetadata(ctx);
  await mixpilot.checkCrossfadeAndMonitorStatus(ctx);
  await settings.checkServerSetup(ctx);
  await microphone.checkMicrophoneSettings(ctx);
  await library.checkIssuesAndBackgroundSync(ctx);
  await settings.checkSavedServerAccess(ctx);
  await account.checkAccountMenu(ctx);
  await settings.checkLatePasswordResponse(ctx);
  const playlistSelection = await library.checkPlaylistSelection(ctx);
  await mixpilot.checkLocalMonitorLevels(ctx);
  await topic.checkTopicAndWishbox(ctx);
  const liveStartMetrics = await liveStart.checkLiveStart(ctx);
  await showJingles.checkAutoDjCountdown(ctx);
  await showJingles.checkIntroAndOutro(ctx);
  await mixpilot.checkTransitions(ctx);
  await microphone.checkMicrophoneError(ctx);
  await wishes.checkWishes(ctx);
  await layout.checkGuidedTourAndPanels(ctx);
  await layout.checkRenderDensity(ctx);
  await wishes.checkEmptyWishScreens(ctx);
  await account.checkSignOutAndSignIn(ctx);
  console.log(JSON.stringify({ renderer: "passed",
    darkActiveControlThemes: new Set(activeContrasts.map(result=>result.theme)).size,
    minimumActiveThumbContrast: Math.min(...activeContrasts.filter(result=>result.kind==='thumb').map(result=>result.ratio)),
    minimumSelectedTextContrast: Math.min(...activeContrasts.filter(result=>result.kind==='text').map(result=>result.ratio)),
    rampFollowsNativePosition: true, rampPauseSeekAndTwoDecks: true, rampUnknownAndUncertainExplicit: true,
    rampRevisionAndRecordingBinding: true, wishAutomaticQueuePositions: true, wishOrderConflictsVisible: true, tracksPlayed: 28, lateRefills: 20,
    freePlaylistGenres: true, libraryGenreSuggestions: playlistSelection.populatedGenres.length, fixedPlaylistDecades: playlistSelection.decadeOptions.length,
    playlistCreationBeforeImport: true, genreAndDecadeAssignment: true,
    crossfadeOnAndOff: true, lateCrossfadeShortened: true, trackEndsDuringPreparation: true, decoderPrerollSupported: true, failedStartsKeepQueue: true,
    microphoneErrorSurvivesStatusAndSettings: true, successfulRetryClearsError: true, monitorControlsDoNotChangeStream: true,
    nativeFadeEventDriven: true, automaticLiveStart: true, noRestartOnReconnect: true, noLiveStartOption: true,
    emptyQueueWarning: true, warningCancelEscapeAndBackdrop: true, warningGuardsDuplicateClicks: true,
    confirmedEmptyLiveStart: true, lateTracksAndPlaylistStartAndPrepareDecks: true,
    waitsForQueue: true, preservesPlayingDeck: true, hiddenWindow: !win.isVisible(), cueInAndCueOutRespected: true,
    handshakeStartsWithoutAnalysis: true, spcastModeratorSetup: true, settingsTabs: true,
    typedAndSavedPasswordVisibility: true, latePasswordResponseDiscarded: true, microphoneTabs: true,
    windowsDefaultMicrophonePreselected: true, libraryIssueDetails: true, prominentControlLabels: true,
    broadcastErrorsWithoutTechnicalPrefix: true, dynamicTransitionDefaults: true, monitorReconnectStatus: true,
    quietBackgroundLibraryChecks:true,unchangedCatalogPreservesFocus:true,liveControlsAlignedWithQueue:true,
    preparationBeforeConnection:true,optionalJingles:true,introHoldsMusic:true,outroEditableWhileLive:true,
    outroWaitsForCompletion:true,immediateAbortPreventsLateMusic:true,missingJingleBlocksHandshake:true,
    metadataChangesDeduplicated:true,metadataRetryVisible:true,metadataRestoredOnReconnect:true,staleMetadataResponsesIgnored:true,
    repeatedDjHandover:true,cancelledHandoverPreparation:true,logoutDespiteCloudError:true,signInFailureAndRetry:true,passwordReset:true,
    initialsAccountMenu:true,accountMenuKeyboardAndBothModes:true,accountSettingsSeparated:true,unnamedAccountMenuAvailable:true,
    logoutErrorVisible:true,logoutLiveConfirmation:true,logoutClearsDecksAndQueue:true,subsequentDjSignIn:true,
    microphoneFailureDoesNotBlockSignIn:true,microphonePreparationDoesNotDelaySignIn:true,hotkeySurvivesMicrophoneFailure:true,
    wishOrderAndSupplementalMissingList:true,reactiveWishLibraryMatch:true,wishQueueAction:true,wishConnectionErrorAndRetry:true,
    confirmedWishPlanning:true,waitsForNativeProjection:true,nativeWishReorderAndRemoval:true,wishConflictVisible:true,
    fluidPanelDimensions:true,compactHeaderInBothModes:true,guidedTourSteps:23,singleGuidedTour:true,
    savedTopicSeparatedFromDraft:true,topicSurvivesStartAbort:true,wishboxSwitchByKeyboard:true,wishboxWaitsForAck:true,wishboxFailureKeepsConfirmedState:true,wishboxInsideSharedCardResponsive:true,
    threeWishActionsWithIcons:true,historicalPlayingIsNotPlayed:true,noSixActionMenu:true,
    automaticWishPreparationFromQueue:true,automaticPlayedOnBothDecks:true,preloadingNeverPlayed:true,
    quietFirebaseConfirmations:true,queueFitsPanelAndCompleteMenu:true,
    showTopicAboveWishCard:true,threeHeadingsSameSize:true,noDuplicateNormalBroadcastStatus:true,longTopicFitsBothModesAndSizes:true,
    guidedToursCheckedInBothModesAndSizes:true,renderDensity125And150:true,liveStartMetrics }, null, 2));
}

main().then(() => { clearTimeout(watchdog); if (win && !win.isDestroyed()) win.destroy(); app.exit(0); }).catch(error => {
  clearTimeout(watchdog); console.error(error.stack); if (win && !win.isDestroyed()) win.destroy(); app.exit(1);
});
