// Fachlicher Ablauf des authentisierten Knuddels-Status nach Vertrag V1:
// Senderstatus und Wunschquittungen speichern, Wunschpakete projizieren,
// Altaufträge quittieren und die HTTP-200-Antwort mit offenen Aufträgen bilden.
// Liefert { status, body }; Transport und Authentisierung liegen in knuddels-state-http.js.
const crypto = require("node:crypto");
const { pendingWishes, fitKnuddelsReply } = require("./pending-wishes");
const { parseEvent, applyEvent } = require("./live-studio-wishes");
const { parseControl } = require("./studio-wish-control");
const { TERMINAL_RETENTION_MS, outboxEvent } = require("./live-studio-outbox");
const {
  WISH_STATES, ACTIVE_WISH_STATES, validSubmissionId, validTicker, validStation,
  validScheduleRevision, validModeratorResult, optionalArray,
} = require("./knuddels-state-payload");

const MAX_STATUS_AGE_MS = 45_000;

const reply = (status, body) => ({ status, body });

function createKnuddelsStateV1({ db, Timestamp, FieldValue, logger, commandResults }) {
  const wishOwnerRef = submissionId => db.collection("wishOwners").doc(submissionId);
  const userWishRef = (uid, submissionId) => db.collection("users").doc(uid).collection("wishStatuses").doc(submissionId);

  async function handle(payload) {
    const payloadChecks = {
      payload: !!payload,
      station: !!payload && validStation(payload.station),
      wishUpdates: !!payload && Array.isArray(payload.wishUpdates) && payload.wishUpdates.length <= 100,
    };
    if (Object.values(payloadChecks).some((valid) => !valid)) {
      logger.warn("Rejected Knuddels publish payload", {
        rejectionCode: "invalid_payload",
        failedChecks: Object.keys(payloadChecks).filter((key) => !payloadChecks[key]),
      });
      return reply(400, { error: "invalid_payload" });
    }
    let wishControl;
    try { wishControl = parseControl(payload); }
    catch (error) { return reply(error.status, { error: error.code }); }
    // scheduleResults bleiben im Vertrag zulässig, werden aber ohne Sendeplanaufträge nicht mehr ausgewertet.
    const moderatorResults = optionalArray(payload, "moderatorResults", validModeratorResult, 10);
    const scheduleRevisions = optionalArray(payload, "scheduleRevisions", validScheduleRevision, 4);
    const moderatorRevision = Number.isInteger(payload.moderatorRevision) && payload.moderatorRevision >= 0
      ? payload.moderatorRevision : null;
    const now = Timestamp.now();
    const stationUpdatedAt = Number(payload.station.updatedAt);
    if (Date.now() - stationUpdatedAt > MAX_STATUS_AGE_MS || stationUpdatedAt - Date.now() > 30_000) {
      return reply(409, { error: "stale_state" });
    }

    const updates = [];
    for (const item of payload.wishUpdates) {
      if (!item || !validSubmissionId(item.submissionId) || !WISH_STATES.has(item.state)) {
        logger.warn("Rejected Knuddels wish update", { rejectionCode: "invalid_wish_update" });
        return reply(400, { error: "invalid_wish_update" });
      }
      if (item.position !== null && (!Number.isInteger(item.position) || item.position < 1)) {
        logger.warn("Rejected Knuddels wish position", { rejectionCode: "invalid_position" });
        return reply(400, { error: "invalid_position" });
      }
      updates.push(item);
    }

    let nativeUpdates = [];
    if (payload.studioWishUpdates !== undefined) {
      try {
        if (!Array.isArray(payload.studioWishUpdates)
            || payload.studioWishUpdates.some(item => !/^knuddels:[A-Za-z0-9_-]{1,84}$/.test(item?.submissionId ?? '')
              || (item.origin !== undefined && item.origin !== 'knuddels')))
          throw new Error('invalid-native-wishes');
        nativeUpdates = parseEvent(Buffer.from(JSON.stringify({ schemaVersion: 1, eventId: String(stationUpdatedAt),
          sourceUpdatedAt: Math.trunc(stationUpdatedAt), wishUpdates: payload.studioWishUpdates.map(item => ({ ...item, origin: 'knuddels' })) }))).wishUpdates;
        if (nativeUpdates.length + updates.length > 100) throw new Error('too-many-wishes');
      } catch { return reply(400, { error: 'invalid_studio_wish_update' }); }
    }

    const stationRef = db.doc("station/current");
    let outcome;
    try { outcome = await db.runTransaction(async (transaction) => {
      if ((await transaction.get(db.doc('studioProtocol/current'))).data()?.authority === 'studio')
        throw Object.assign(new Error('legacy_writer_disabled'), { status: 409, code: 'legacy_writer_disabled' });
      if ((await transaction.get(db.doc('studioProtocol/current'))).data()?.frozen)
        throw Object.assign(new Error('migration_frozen'), { status: 409, code: 'migration_frozen' });
      const current = await transaction.get(stationRef);
      const previousData = current.exists ? current.data() : {};
      const previous = current.exists ? previousData.updatedAt : null;
      const previousMs = previous && typeof previous.toMillis === "function" ? previous.toMillis() : null;
      if (previousMs > stationUpdatedAt) return "older";
      // Identische Zeitstempel sind idempotent: auch Wunschstatus/TTL nicht erneut schreiben.
      if (previousMs === stationUpdatedAt) return "duplicate";

      const owners = await Promise.all(updates.map((item) => transaction.get(wishOwnerRef(item.submissionId))));
      const inboxes = await Promise.all(updates.map((item) => transaction.get(db.doc(`pendingWishes/${item.submissionId}`))));
      // Alle Lesezugriffe müssen vor dem ersten Transaktions-Schreibzugriff liegen.
      const stationData = {
        wishboxOpen: payload.station.wishboxOpen,
        onAir: payload.station.onAir,
        moderatorNick: payload.station.moderatorNick,
        topic: payload.station.topic,
        updatedAt: Timestamp.fromMillis(stationUpdatedAt),
        serverTime: now,
      };
      if (Object.prototype.hasOwnProperty.call(payload.station, "ticker")) {
        if (validTicker(payload.station.ticker)) stationData.ticker = payload.station.ticker;
        else if (Object.prototype.hasOwnProperty.call(previousData, "ticker")) stationData.ticker = previousData.ticker;
      } else if (Object.prototype.hasOwnProperty.call(previousData, "ticker")) {
        // Ältere Knuddels-Publisher kennen ticker noch nicht; vorhandenen Lauftext erhalten.
        stationData.ticker = previousData.ticker;
      }
      transaction.set(stationRef, stationData);
      const forwardedWishUpdates = [...nativeUpdates];
      updates.forEach((item, index) => {
        const ownerSnapshot = owners[index];
        if (!ownerSnapshot.exists) {
          forwardedWishUpdates.push({ submissionId: item.submissionId, state: item.state, position: item.position });
          return;
        }
        const owner = ownerSnapshot.data();
        if (typeof owner.uid !== "string") return;
        // Nach der festen Quittierungsfrist darf eine verspätete Quittung den Fehlschlag nicht wieder öffnen.
        const timedOut = owner.failureReason === "delivery_timeout" ||
          (owner.state === "pending" && owner.deliveryDeadlineAt?.toMillis?.() <= Date.now());
        const state = timedOut ? "discarded" : item.state;
        // Eine bereits quittierte Übermittlung wird durch ein späteres pending nicht zurückgesetzt.
        if (state === "pending" && owner.state && owner.state !== "pending") return;
        const wishText = typeof owner.wishText === "string" ? owner.wishText
          : inboxes[index].exists && typeof inboxes[index].data().text === "string" ? inboxes[index].data().text : null;
        forwardedWishUpdates.push({ submissionId: item.submissionId, state,
          position: ACTIVE_WISH_STATES.has(state) ? item.position : null,
          ...(ACTIVE_WISH_STATES.has(state) && wishText ? { text: wishText } : {}),
          ...(ACTIVE_WISH_STATES.has(state) && (owner.origin || inboxes[index].data()?.origin)
            ? { origin: owner.origin || inboxes[index].data().origin } : {}),
          ...(ACTIVE_WISH_STATES.has(state) && (owner.wishDisplayName || inboxes[index].data()?.displayName)
            ? { displayName: owner.wishDisplayName || inboxes[index].data().displayName } : {}) });
        const expiresAt = state === "done" || state === "discarded"
          ? Timestamp.fromMillis(Date.now() + TERMINAL_RETENTION_MS)
          : FieldValue.delete();
        transaction.set(userWishRef(owner.uid, item.submissionId), {
          state,
          position: ACTIVE_WISH_STATES.has(state) ? item.position : null,
          updatedAt: now,
          expiresAt,
          ...(timedOut ? { failureReason: "delivery_timeout" } : {}),
        }, { merge: true });
        transaction.set(wishOwnerRef(item.submissionId), {
          uid: owner.uid,
          state,
          expiresAt,
          ...(ACTIVE_WISH_STATES.has(state) && wishText ? { wishText } : { wishText: FieldValue.delete() }),
          ...(!ACTIVE_WISH_STATES.has(state) ? { wishDisplayName: FieldValue.delete() } : {}),
          ...(timedOut ? { failureReason: "delivery_timeout" } : {}),
        }, { merge: true });
        if (state !== "pending" && owner.deliveryDeadlineAt) transaction.delete(db.doc(`pendingWishes/${item.submissionId}`));
      });
      if (forwardedWishUpdates.length > 0) {
        const eventId = String(Math.trunc(stationUpdatedAt));
        transaction.create(db.doc(`liveStudioWishOutbox/${eventId}`), {
          schemaVersion: 1,
          sourceUpdatedAt: Math.trunc(stationUpdatedAt),
          wishUpdates: forwardedWishUpdates,
          ...(nativeUpdates.length ? { nativeDigest: crypto.createHash('sha256').update(JSON.stringify(nativeUpdates)).digest('hex') } : {}),
          state: "pending",
          createdAt: now,
          expiresAt: Timestamp.fromMillis(now.toMillis() + TERMINAL_RETENTION_MS),
        });
      }
      return "written";
    }); } catch (error) {
      if (!error.status) logger.warn('Knuddels-Status konnte nicht gespeichert werden', { rejectionCode: 'internal' });
      return reply(error.status || 500, { error: error.status ? error.code : 'internal' });
    }
    if (outcome === "older") return reply(409, { error: "stale_state" });
    if (nativeUpdates.length || updates.length) {
      try {
        const eventId = String(Math.trunc(stationUpdatedAt));
        const snapshot = await db.doc(`liveStudioWishOutbox/${eventId}`).get();
        const outbox = snapshot.data();
        const digest = crypto.createHash('sha256').update(JSON.stringify(nativeUpdates)).digest('hex');
        if (nativeUpdates.length && (!snapshot.exists || outbox.nativeDigest !== digest)) {
          return reply(409, { error: 'native_wish_version_conflict' });
        }
        // Build 391 quittiert seine dauerhaften Sendemarker bei accepted:true.
        // Wunschpakete deshalb vor HTTP 200 tatsächlich in die Projektion übernehmen.
        // Die dauerhafte Outbox samt wiederholendem Trigger bleibt als Verlustschutz.
        if (snapshot.exists && outbox.state !== 'delivered') await applyEvent(db, outboxEvent(eventId, outbox));
      } catch (error) {
        logger.warn('Native Wunschprojektion noch nicht bestätigt', { rejectionCode: error.status ? error.code : 'projection_unavailable' });
        return reply(error.status || 503, { error: error.status ? error.code : 'projection_unavailable' });
      }
    }
    await Promise.all(scheduleRevisions.map(commandResults.saveScheduleRevision));
    if (moderatorRevision !== null) await commandResults.saveModeratorRevision(moderatorRevision);
    await commandResults.applyModeratorResults(moderatorResults);
    const wishes = await pendingWishes(db, { includeOrigin: payload.wishMetadataVersion === 1 });
    // Vertragsfeld bleibt: Sendeplanaufträge an Knuddels gibt es nicht mehr, die Liste ist immer leer.
    const scheduleCommands = [];
    const moderatorCommands = await commandResults.pendingModeratorCommands();
    // Vertragsfeld bleibt: ohne die entfallene Wunschregie gibt es keine offenen Studio-Wunschaufträge.
    const studioWishCommands = wishControl?.control?.version === 1 ? [] : undefined;
    const body = fitKnuddelsReply({ accepted: true, serverTime: Date.now(), wishes, scheduleCommands, moderatorCommands,
      ...(studioWishCommands !== undefined ? { studioWishCommands } : {}) });
    if (!body) {
      logger.warn('Knuddels-Antwort überschreitet den vereinbarten Transportbereich', { rejectionCode: 'reply_too_large' });
      return reply(503, { error: 'reply_too_large' });
    }
    return reply(200, body);
  }

  return { handle };
}

module.exports = { createKnuddelsStateV1 };
