const { initializeApp } = require("firebase-admin/app");
const { Timestamp, getFirestore } = require("firebase-admin/firestore");
const { HttpsError, onCall, onRequest } = require("firebase-functions/v2/https");
const { fillAutoDJ } = require("./schedule-projection");
const { PAGE_IDS, publicPage, richText, richPlain } = require('./content-contract.generated');
const { createQueue } = require('./studio-queue');
const { getAuth } = require('firebase-admin/auth');
const { createStudioAccess } = require('./studio-access');
const { createPermissions } = require('./permissions.generated');

initializeApp();
const db = getFirestore();
const studioQueue = createQueue({ db, Timestamp });
const OPTIONS = { region: "europe-west3", enforceAppCheck: true, maxInstances: 2, concurrency: 8, timeoutSeconds: 15, memory: "256MiB" };
const SUBMISSION_ID = /^[a-zA-Z0-9_-]{1,80}$/;
const WISH_STATES = new Set(["pending", "received", "queued", "preparing", "playing", "done", "discarded"]);
const ACTIVE_STATES = new Set(["pending", "received", "queued", "preparing", "playing"]);
const SCHEDULE_MODERATOR_NICK = /^[^\u0000-\u001f\u007f]{1,50}$/;

function requireAuthenticated(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Bitte melde dich erneut an.");
  return request.auth.uid;
}

exports.getPublicPageContent = onCall(OPTIONS, async request => {
  if (!request.data || Object.keys(request.data).some(key => key !== 'pageId') || !PAGE_IDS.includes(request.data.pageId)) throw new HttpsError('invalid-argument','Diese Seite ist unbekannt.');
  try {
    const snapshot = await db.doc(`editorialContent/${request.data.pageId}`).get();
    return publicPage(request.data.pageId, snapshot.exists ? snapshot.data() : null);
  } catch { throw new HttpsError('unavailable','Die Seitentexte sind gerade nicht verfügbar.'); }
});

function millis(value) {
  if (value instanceof Timestamp || typeof value?.toMillis === "function") return value.toMillis();
  return Number(value) || 0;
}

function publicStationState(data, trackData, now) {
  const updatedAt = millis(data.updatedAt);
  const fresh = updatedAt > 0 && now - updatedAt <= 45_000 && updatedAt - now <= 30_000
    && (data.contractVersion !== 2 || data.broadcastState === 'ended' || data.broadcastState === 'live' && data.validUntil > now);
  const trackUpdatedAt = millis(trackData?.updatedAt);
  const trackFresh = trackUpdatedAt > 0 && now - trackUpdatedAt <= 6 * 60 * 60 * 1000 && trackUpdatedAt - now <= 30_000;
  const ticker = data.ticker;
  const validTicker = ticker && typeof ticker === "object" && !Array.isArray(ticker) &&
    ticker.enabled === true && typeof ticker.text === "string" && ticker.text.trim().length > 0 &&
    ticker.text.length <= 300 && [32, 48, 72].includes(ticker.speed) &&
    ["left", "right"].includes(ticker.direction);
  return {
    wishboxOpen: fresh && data.wishboxOpen === true,
    onAir: fresh && data.onAir === true,
    moderatorNick: fresh && typeof data.moderatorNick === "string" ? data.moderatorNick : null,
    topic: fresh && typeof data.topic === "string" ? data.topic : null,
    ticker: (data.contractVersion === 2 ? millis(data.tickerUpdatedAt) > now - 45_000 : fresh) && validTicker ? ticker : null,
    ...(data.contractVersion === 2 ? { contractVersion: 2, protocolEpoch: data.protocolEpoch,
      revision: data.revision, queueRevision: data.queueRevision ?? 0, validUntil: fresh ? data.validUntil : 0,
      broadcastState: fresh ? data.broadcastState : 'unknown' } : {}),
    currentSong: trackFresh && typeof trackData?.title === "string" ? trackData.title : null,
    currentArtist: trackFresh && typeof trackData?.artist === "string" ? trackData.artist : null,
    currentTrackOrigin: trackFresh && ["live", "autodj", "offline"].includes(trackData?.origin) ? trackData.origin : null,
    currentTrackUpdatedAt: trackFresh ? trackUpdatedAt : 0,
    updatedAt: fresh ? updatedAt : 0,
    serverTime: now,
  };
}

async function verifiedStation(snapshot) {
  const data = snapshot.exists ? snapshot.data() : {};
  if (data.contractVersion !== 2 || data.onAir !== true) return data;
  try {
    const state = (await db.doc('studioBroadcast/current').get()).data();
    if (state?.state !== 'live' || state.validUntil <= Date.now() || state.nick !== data.moderatorNick
        || state.revision !== data.revision) throw Error('expired');
    const access = createStudioAccess({ db, auth: getAuth(), permissions: createPermissions({ db }) });
    await access.account(state.ownerUid); const current = await access.read(state.ownerUid);
    if (current.linkRevision !== state.linkRevision || current.targetBindingRevision !== state.targetBindingRevision) throw Error('binding_changed');
    return data;
  } catch { return { ...data, onAir: false, wishboxOpen: false, moderatorNick: null, topic: null, broadcastState: 'unknown', updatedAt: 0, validUntil: 0 }; }
}

function berlinToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function mondayOf(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function scheduleDays(week) {
  const monday = new Date(`${week}T00:00:00.000Z`);
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(monday);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  });
}

function legacyScheduleId(week, id) {
  return `mw_${week.replaceAll("-", "")}_${id}`;
}

function publicScheduleEntry(entry, week) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
      !(typeof entry.id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(entry.id)) &&
        !(Number.isInteger(entry.id) && entry.id > 0) || typeof entry.date !== "string" ||
      !["live", "autodj"].includes(entry.kind) || !["fixed", "openEnd", "allDay"].includes(entry.timing) ||
      typeof entry.start !== "string" || !/^(?:[01]\d|2[0-3]):00$/.test(entry.start) ||
      typeof entry.moderator !== "string" || !SCHEDULE_MODERATOR_NICK.test(entry.moderator.trim()) ||
      (entry.timing === "fixed" && (typeof entry.end !== "string" || !/^(?:[01]\d|2[0-3]):00$/.test(entry.end))) ||
      (entry.topic !== null && typeof entry.topic !== "string")) return null;
  return { id: typeof entry.id === "string" ? entry.id : legacyScheduleId(week, entry.id), date: entry.date, start: entry.start,
    end: typeof entry.end === "string" ? entry.end : "", until: typeof entry.until === "number" ? entry.until : null,
    kind: entry.kind, timing: entry.timing, week: typeof entry.week === "string" ? entry.week : null,
    topic: entry.topic, moderator: entry.moderator };
}

async function readPublicSchedule(selectedWeek) {
  const today = berlinToday();
  const days = scheduleDays(selectedWeek);
  const metaSnapshot = await db.doc(`publicSchedules/${selectedWeek}`).get();
  const stored = metaSnapshot.exists ? metaSnapshot.data() : {};
  const meta = stored.source === "firebase" ? stored : { revision: 0, entries: [] };
  if (!Number.isSafeInteger(meta.revision) || meta.revision < 0 || !Array.isArray(meta.entries) || meta.entries.length > 200) throw new Error("schedule_entries");
  const entries = meta.entries.map((entry) => publicScheduleEntry(entry, selectedWeek));
  if (entries.some((entry) => !entry || !days.includes(entry.date))) throw new Error("schedule_invalid");
  return { version: 1, ok: true, ready: true, week: selectedWeek, today,
    days, revision: meta.revision, previousRevision: null, boundaryRevision: null, entries: fillAutoDJ(selectedWeek, entries),
    knuddelsSyncState: typeof meta.knuddelsSyncState === "string" ? meta.knuddelsSyncState : null,
    knuddelsSyncError: typeof meta.knuddelsSyncError === "string" ? meta.knuddelsSyncError : null };
}

exports.getPublicStationState = onRequest(
  { region: "europe-west3", cors: true, maxInstances: 2, concurrency: 8, timeoutSeconds: 10, memory: "256MiB" },
  async (request, response) => {
    response.set("Cache-Control", "no-store");
    response.set("X-Content-Type-Options", "nosniff");
    if (request.method !== "GET") {
      response.set("Allow", "GET").status(405).json({ error: "method_not_allowed" });
      return;
    }
    try {
      const [snapshot, trackSnapshot] = await Promise.all([
        db.doc("station/current").get(), db.doc("currentTrack/current").get(),
      ]);
      response.status(200).json(publicStationState(
        await verifiedStation(snapshot), trackSnapshot.exists ? trackSnapshot.data() : {}, Date.now(),
      ));
    } catch {
      response.status(503).json({ error: "station_state_unavailable" });
    }
  },
);

exports.getPublicScheduleHttp = onRequest(
  { region: "europe-west3", cors: true, maxInstances: 2, concurrency: 8, timeoutSeconds: 10, memory: "256MiB" },
  async (request, response) => {
    response.set("Cache-Control", "no-store");
    response.set("X-Content-Type-Options", "nosniff");
    if (request.method !== "GET") {
      response.set("Allow", "GET").status(405).json({ error: "method_not_allowed" });
      return;
    }
    const today = berlinToday();
    const currentWeek = mondayOf(today);
    const week = request.query.week;
    const selectedWeek = mondayOf(week);
    if (!selectedWeek || selectedWeek !== week) {
      response.status(400).json({ error: "invalid_week" });
      return;
    }
    const delta = Math.round((Date.parse(`${selectedWeek}T00:00:00Z`) - Date.parse(`${currentWeek}T00:00:00Z`)) / 86_400_000);
    if (![-7, 0, 7].includes(delta)) {
      response.status(400).json({ error: "week_out_of_range" });
      return;
    }
    try {
      response.status(200).json(await readPublicSchedule(selectedWeek));
    } catch {
      response.status(503).json({ error: "schedule_unavailable" });
    }
  },
);

exports.getPublicSchedule = onCall(OPTIONS, async (request) => {
  const week = request.data?.week;
  const selectedWeek = mondayOf(week);
  if (!selectedWeek || selectedWeek !== week) throw new HttpsError("invalid-argument", "Ungültige Sendeplanwoche.");
  const delta = Math.round((Date.parse(`${selectedWeek}T00:00:00Z`) - Date.parse(`${mondayOf(berlinToday())}T00:00:00Z`)) / 86_400_000);
  if (![-7, 0, 7].includes(delta)) throw new HttpsError("invalid-argument", "Diese Sendeplanwoche ist nicht verfügbar.");
  try {
    return await readPublicSchedule(selectedWeek);
  } catch {
    throw new HttpsError("unavailable", "Der Sendeplan ist gerade nicht verfügbar.");
  }
});

exports.getPublicTeam = onCall(OPTIONS, async (request) => {
  try {
    const snapshot = await db.doc("editorialTeam/current").get();
    if (!snapshot.exists) return { version: 1, ok: true, ready: true, revision: 0, profileRevision: 0, contentRevision: 0, moderators: [], profiles: [] };
    const data = snapshot.data();
    if (!Number.isInteger(data.revision) || data.revision < 0 || !Array.isArray(data.moderators) || data.moderators.length > 50) {
      throw new Error("team_invalid");
    }
    const moderators = data.moderators.map((item) => {
      if (!item || typeof item.nick !== "string" || !item.nick.trim() || item.nick.trim().length > 50) {
        throw new Error("team_entry_invalid");
      }
      return { nick: item.nick.trim() };
    });
    // Öffentliche Profile stehen ausschließlich in profiles; Profil- und Inhaltsrevision sind Pflichtfelder.
    const source = data.profiles;
    if (!Array.isArray(source) || source.length > 50 ||
        !Number.isSafeInteger(data.profileRevision) || data.profileRevision < 0) throw new Error("profiles_invalid");
    const profiles = source.map(p => {
      if (!p || typeof p.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(p.id) ||
          typeof p.nick !== "string" || !p.nick.trim() || p.nick.length > 50 ||
          !Array.isArray(p.functions) || p.functions.length > 8 ||
          p.functions.some(value => typeof value !== "string" || !value.trim() || value.length > 40) ||
          !["female", "male", "unspecified"].includes(p.gender) ||
          typeof p.about !== "string" || p.about.length > 1200 || typeof p.music !== "string" || p.music.length > 300 ||
          typeof p.photo !== "string" || p.photo.length > 2048) throw new Error("profile_invalid");
      // Ausschließlich öffentliche Felder ausgeben; keine Storagepfade oder Auftrags-/Kontodaten.
      const content = {};
      for (const [field,max] of [['about',1200],['music',300]]) {
        content[field+'Content'] = richText(p[field+'Content'],max);
        if (richPlain(content[field+'Content']) !== p[field]) throw new Error('profile_plain_mismatch');
      }
      return { id: p.id, nick: p.nick, functions: p.functions, gender: p.gender, about: p.about, music: p.music, photo: p.photo, ...content };
    });
    if (new Set(profiles.map(p => p.id)).size !== profiles.length) throw new Error("duplicate_profile");
    if (!Number.isSafeInteger(data.contentRevision) || data.contentRevision < 0) throw new Error('team_content_revision');
    return { version: 1, ok: true, ready: true, revision: data.revision, moderators, profileRevision: data.profileRevision, contentRevision: data.contentRevision, profiles };
  } catch {
    throw new HttpsError("unavailable", "Das Team ist gerade nicht verfügbar.");
  }
});

exports.getWishboxStatus = onCall(OPTIONS, async (request) => {
  const now = Date.now();
  const [snapshot, trackSnapshot] = await Promise.all([
    db.doc("station/current").get(), db.doc("currentTrack/current").get(),
  ]);
  return publicStationState(await verifiedStation(snapshot), trackSnapshot.exists ? trackSnapshot.data() : {}, now);
});

exports.getWishStatus = onCall(OPTIONS, async (request) => {
  const uid = requireAuthenticated(request);
  const submissionId = request.data?.submissionId;
  if (typeof submissionId !== "string" || !SUBMISSION_ID.test(submissionId)) {
    throw new HttpsError("invalid-argument", "Die Wunschabfrage ist ungültig.");
  }
  const snapshot = await db.collection("users").doc(uid).collection("wishStatuses").doc(submissionId).get();
  if (snapshot.data()?.wishRevision !== undefined) {
    try { return await studioQueue.ownStatus(submissionId, { uid }); }
    catch (error) { throw new HttpsError(error.status === 403 ? 'permission-denied' : 'unavailable', 'Der Wunschstatus ist gerade nicht verfügbar.'); }
  }
  if (!snapshot.exists) return { state: "pending", position: null };
  const data = snapshot.data();
  if (data.expiresAt && millis(data.expiresAt) <= Date.now()) return { state: "pending", position: null };
  const state = WISH_STATES.has(data.state) ? data.state : "pending";
  return { state, position: ACTIVE_STATES.has(state) && Number.isInteger(data.position) && data.position > 0 ? data.position : null };
});
