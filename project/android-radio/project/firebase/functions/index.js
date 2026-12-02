// Einstieg der Codebase default: verbindet die Fachmodule mit Firebase und exportiert die Functions.
// Fachliche Prüfungen und Datenzugriffe liegen in den jeweiligen Modulen.
const { initializeApp } = require("firebase-admin/app");
const { Timestamp, FieldValue, getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { listenerCleanupStore, createListenerAccountCleanup } = require("./listener-account-cleanup");
const { getStorage } = require("firebase-admin/storage");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { createSongRatings } = require("./song-ratings");
const { createProfileEditor, downloadPhotoURL } = require("./team-profiles");
const { createPageContent, bumpTeam } = require("./page-content");
const { createScheduleStore } = require("./schedule-store");
const { createPermissions, PAGE_KEYS } = require("./permissions");
const { createQueue } = require('./studio-queue');
const { createStudioAccess } = require('./studio-access');
const { createEditorialIdentity } = require('./editorial-identity');
const { createEditorialDrafts } = require('./editorial-drafts');
const { createPageReview } = require('./page-review');
const { createScheduleReview } = require('./schedule-review');
const { createTeamReview } = require('./team-review');
const { createWishSubmission } = require('./wish-submission');
const { createEditorAccess } = require('./editor-access');
const { createScheduleChanges } = require('./schedule-changes');
const { createModeratorCommands } = require('./moderator-commands');
const { createAppearanceSettings } = require('./appearance-settings');

initializeApp();
const db = getFirestore();
const permissions = createPermissions({ db });
const editorialIdentity = createEditorialIdentity({ db, permissions, HttpsError });
const studioAccess = createStudioAccess({ db, auth: getAuth(), permissions });
const studioQueue = createQueue({ db, Timestamp, access: studioAccess });
const editorAccess = createEditorAccess({ db, getAuth, HttpsError, permissions, identity: editorialIdentity });
const saveSchedule = createScheduleStore({ db, Timestamp, HttpsError, identity: editorialIdentity });
const submitProfileChange = createProfileEditor({ db, Timestamp, HttpsError,
  bucket: () => getStorage().bucket(), downloadURL: downloadPhotoURL,
  identity: editorialIdentity,
  warn: message => console.warn(message) });
const editorialDrafts = createEditorialDrafts({ db, Timestamp, HttpsError, authorizeList: editorAccess.authorizeDraftList, adapters: {
  page: createPageReview({ db, Timestamp, HttpsError, permissions }),
  schedule: createScheduleReview({ db, HttpsError, permissions, identity: editorialIdentity, save: saveSchedule }),
  team: createTeamReview({ db, Timestamp, HttpsError, permissions, identity: editorialIdentity, editor: submitProfileChange }),
} });
const scheduleChanges = createScheduleChanges({ db, HttpsError, scheduleRole: editorAccess.scheduleRole, save: saveSchedule });
const moderatorCommands = createModeratorCommands({ db, Timestamp, HttpsError, permissions, identity: editorialIdentity,
  editorCapability: editorAccess.editorCapability, submitProfileChange, bumpTeam });

const STANDARD_OPTIONS = { region: "europe-west3", enforceAppCheck: true, maxInstances: 2, concurrency: 8, timeoutSeconds: 15, memory: "256MiB" };
// Die Zugriffsprüfungen skalieren wie alle Callables auf null (Kostenentscheid 2. Dezember 2026,
// ersetzt minInstances: 1 vom 11. November 2026). Der erste Aufruf nach einer Pause enthält einen Kaltstart.
const ACCESS_OPTIONS = STANDARD_OPTIONS;

exports.submitWish = onCall(STANDARD_OPTIONS, createWishSubmission({ db, Timestamp, FieldValue, HttpsError, studioQueue }));
exports.getScheduleEditorAccess = onCall(ACCESS_OPTIONS, editorAccess.scheduleEditorAccess);
exports.getModeratorEditorAccess = onCall(ACCESS_OPTIONS, editorAccess.moderatorEditorAccess);

const DRAFT_OPTIONS = { region: 'europe-west3', enforceAppCheck: true, maxInstances: 2, concurrency: 1, timeoutSeconds: 60, memory: '512MiB' };
exports.submitEditorialDraft = onCall(DRAFT_OPTIONS, editorialDrafts.submit);
exports.reviewEditorialDraft = onCall(DRAFT_OPTIONS, editorialDrafts.decide);
exports.listEditorialDrafts = onCall(DRAFT_OPTIONS, editorialDrafts.list);

exports.submitScheduleChange = onCall(STANDARD_OPTIONS, scheduleChanges.submit);
exports.getScheduleChangeStatus = onCall(STANDARD_OPTIONS, scheduleChanges.status);

const songRatings = createSongRatings({ db, Timestamp, HttpsError, canViewCharts: async uid => (await permissions.get(uid)).chartsView, canManageCharts: async uid => (await permissions.get(uid)).chartsManage, now: () => Date.now(),
  loadHistory: process.env.FUNCTIONS_EMULATOR === "true" && ["demo-radio-mischwerk-team", "demo-radio-mischwerk-charts"].includes(process.env.GCLOUD_PROJECT)
    ? async () => { const snapshot = await db.doc("_testSongHistory/current").get(); return snapshot.data()?.rows || []; }
    : undefined });
const SONG_RATING_OPTIONS = { region: "europe-west3", enforceAppCheck: true, maxInstances: 2, concurrency: 8, timeoutSeconds: 60, memory: "256MiB" };
exports.getRecentSongRatings = onCall(SONG_RATING_OPTIONS, songRatings.getRecent);
exports.getSongRatingSettings = onCall(SONG_RATING_OPTIONS, songRatings.getSettings);
exports.setSongRatingVisibility = onCall(SONG_RATING_OPTIONS, songRatings.setVisibility);
exports.submitSongRating = onCall(SONG_RATING_OPTIONS, songRatings.submit);
exports.getSongRatingMonths = onCall(SONG_RATING_OPTIONS, songRatings.months);
exports.getMonthlySongRatings = onCall(SONG_RATING_OPTIONS, songRatings.monthlyReport);
exports.closeSongRatingMonths = onSchedule({ region: "europe-west3", schedule: "0 0 1 * *", timeZone: "Europe/Berlin",
  retryCount: 3, maxInstances: 1, timeoutSeconds: 120, memory: "256MiB" }, async () => { await songRatings.close(); });

exports.setSeasonalAppearance = onCall(STANDARD_OPTIONS, createAppearanceSettings({ db, Timestamp, HttpsError, permissions }));

exports.savePageContent = onCall(STANDARD_OPTIONS,
  createPageContent({ db, Timestamp, HttpsError, authorize: request => editorAccess.editorCapability(request, PAGE_KEYS[request.data?.pageId] || "homepageEdit") }),
);

exports.submitModeratorChange = onCall(
  { region: "europe-west3", enforceAppCheck: true, maxInstances: 2, concurrency: 1, timeoutSeconds: 60, memory: "512MiB" },
  moderatorCommands.submit,
);
exports.getModeratorChangeStatus = onCall(STANDARD_OPTIONS, moderatorCommands.status);

// Privater täglicher Wartungsauftrag; keine öffentliche Konten- oder Löschschnittstelle.
exports.cleanUnusedListenerAccounts = onSchedule({ region: 'europe-west3', schedule: '20 3 * * *',
  timeZone: 'Europe/Berlin', maxInstances: 1, timeoutSeconds: 300, memory: '256MiB', retryCount: 0 }, async () => {
  const cleanup = createListenerAccountCleanup({ auth: getAuth(), store: listenerCleanupStore(db, Timestamp) });
  console.info('Hörerkonten bereinigt', await cleanup({ apply: true }));
});
