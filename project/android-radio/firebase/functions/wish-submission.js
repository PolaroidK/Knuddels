"use strict";

const { createHash } = require("node:crypto");

// Annahme von Hörerwünschen über submitWish: Eingabeprüfung, Studio-Queue oder bisheriger atomarer Relayweg.
const DELIVERY_TIMEOUT_MS = 180_000;
const SUBMIT_INTERVAL_MS = 30_000;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const SUBMISSION_ID = /^[a-zA-Z0-9_-]{1,80}$/;

function cleanWishText(value) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > 300 || /[\u0000-\u001f\u007f]/u.test(text)
      || /(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:de|com|net|org|fm|to|ly)\b)/i.test(text)) return null;
  return text;
}

function millis(value) {
  return typeof value?.toMillis === "function" ? value.toMillis() : 0;
}

function receipt(submissionId, status) {
  return {
    accepted: true,
    submissionId,
    message: status.state === "pending" ? "Dein Wunsch wird übermittelt …" : "Der aktuelle Wunschstatus wird angezeigt.",
    state: status.state,
    position: status.position ?? null,
    deliveryDeadlineAt: millis(status.deliveryDeadlineAt) || null,
    serverTime: Date.now(),
  };
}

function createWishSubmission({ db, Timestamp, FieldValue, HttpsError, studioQueue }) {
  return async function submitWish(request) {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "Bitte melde dich erneut an.");
    const data = request.data;
    if (!data || typeof data !== "object" || Array.isArray(data) || typeof data.submissionId !== "string" || !SUBMISSION_ID.test(data.submissionId)) {
      throw new HttpsError("invalid-argument", "Die Wunschübertragung ist ungültig.", { relayCode: "INVALID" });
    }
    const text = cleanWishText(data.text);
    if (!text || (data.displayName != null && (typeof data.displayName !== "string" || data.displayName.trim().length > 50))) {
      throw new HttpsError("invalid-argument", "Bitte gib einen gültigen Interpreten und Titel ein.", { relayCode: "INVALID" });
    }
    const displayName = data.displayName?.trim() || null;
    if (displayName && /[\u0000-\u001f\u007f]/u.test(displayName)
        || data.origin !== undefined && !['web', 'android'].includes(data.origin))
      throw new HttpsError('invalid-argument', 'Die Herkunft oder der Name des Wunsches ist ungültig.', { relayCode: 'INVALID' });
    // Bestehende Apps benötigen für die Herkunft keinen neuen Build: App Check attestiert die Firebase-App.
    const attestedOrigin = /^1:[0-9]+:(web|android):[A-Za-z0-9]+$/.exec(request.app?.appId ?? '')?.[1];
    if (attestedOrigin && data.origin && data.origin !== attestedOrigin)
      throw new HttpsError('invalid-argument', 'Die gemeldete Herkunft passt nicht zur angemeldeten App.', { relayCode: 'INVALID' });
    const origin = attestedOrigin ?? data.origin ?? null;
    const submissionId = data.submissionId;
    const digest = createHash("sha256").update(JSON.stringify({ text, displayName }), "utf8").digest("hex");
    const ownerRef = db.doc(`wishOwners/${submissionId}`);
    const statusRef = db.doc(`users/${uid}/wishStatuses/${submissionId}`);
    const inboxRef = db.doc(`pendingWishes/${submissionId}`);
    const limitRef = db.doc(`wishSubmitLimits/${uid}`);
    if ((await db.doc('studioProtocol/current').get()).data()?.authority === 'studio') {
      try { return await studioQueue.submit({ submissionId, uid, text, displayName, origin }); }
      catch (error) {
        const code = error.code === 'rate_limited' ? 'RATE_LIMITED' : ['closed', 'migration_frozen', 'permission_denied', 'target_not_approved', 'nick_required'].includes(error.code) ? 'CLOSED' : 'INVALID';
        throw new HttpsError(code === 'RATE_LIMITED' ? 'resource-exhausted' : code === 'CLOSED' ? 'failed-precondition' : 'invalid-argument',
          code === 'CLOSED' ? 'Die Wunschbox ist deaktiviert.' : 'Der Wunsch konnte nicht verarbeitet werden.',
          { relayCode: code, ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}) });
      }
    }
    return db.runTransaction(async (transaction) => {
      if ((await transaction.get(db.doc('studioProtocol/current'))).data()?.authority === 'studio')
        throw new HttpsError('aborted', 'Der Wunschdienst wurde umgestellt. Bitte mit derselben Kennung erneut versuchen.');
      const nowMs = Date.now();
      const now = Timestamp.fromMillis(nowMs);
      const owner = await transaction.get(ownerRef);
      if (owner.exists) {
        const saved = owner.data();
        if (saved.uid !== uid || saved.submissionDigest !== digest) {
          throw new HttpsError("already-exists", "Diese Einreichungs-ID ist bereits vergeben.", { relayCode: "INVALID" });
        }
        const prior = await transaction.get(statusRef);
        if (!prior.exists) throw new HttpsError("failed-precondition", "Bitte sende einen neuen Wunsch mit neuer Einreichungs-ID.", { relayCode: "INVALID" });
        const status = prior.data();
        // Wiederholungen verlängern weder Frist noch Rate-Limit und legen keinen neuen Auftrag an.
        if (status.state === "pending" && millis(status.deliveryDeadlineAt) <= nowMs) {
          const expiresAt = Timestamp.fromMillis(nowMs + RETENTION_MS);
          const expired = { state: "discarded", position: null, failureReason: "delivery_timeout", updatedAt: now, expiresAt };
          transaction.set(statusRef, expired, { merge: true });
          transaction.set(ownerRef, { state: "discarded", wishText: null,
            wishDisplayName: FieldValue.delete(), failureReason: "delivery_timeout", expiresAt }, { merge: true });
          transaction.create(db.doc(`liveStudioWishOutbox/timeout-${submissionId}`), {
            schemaVersion: 1, sourceUpdatedAt: nowMs, state: 'pending', createdAt: now, expiresAt,
            wishUpdates: [{ submissionId, state: 'discarded', position: null }],
          });
          transaction.delete(inboxRef);
          return receipt(submissionId, { ...status, ...expired });
        }
        return receipt(submissionId, status);
      }
      const [stationSnapshot, limitSnapshot] = await Promise.all([
        transaction.get(db.doc("station/current")), transaction.get(limitRef),
      ]);
      if ((await transaction.get(db.doc('studioProtocol/current'))).data()?.frozen)
        throw new HttpsError('failed-precondition', 'Die Wunschbox ist deaktiviert.', { relayCode: 'CLOSED' });
      const station = stationSnapshot.exists ? stationSnapshot.data() : {};
      const age = nowMs - millis(station.updatedAt);
      if (station.wishboxOpen !== true || !millis(station.updatedAt) || age > 45_000 || age < -30_000) {
        throw new HttpsError("failed-precondition", "Die Wunschbox ist deaktiviert oder nicht erreichbar.", { relayCode: "CLOSED" });
      }
      const last = limitSnapshot.exists ? millis(limitSnapshot.data().lastAcceptedAt) : 0;
      if (last && nowMs - last < SUBMIT_INTERVAL_MS) {
        throw new HttpsError("resource-exhausted", "Bitte warte, bevor du erneut sendest.", {
          relayCode: "RATE_LIMITED", retryAfterSeconds: Math.ceil((last + SUBMIT_INTERVAL_MS - nowMs) / 1000),
        });
      }
      const deliveryDeadlineAt = Timestamp.fromMillis(nowMs + DELIVERY_TIMEOUT_MS);
      const status = { state: "pending", position: null, createdAt: now, updatedAt: now, deliveryDeadlineAt };
      transaction.create(ownerRef, { uid, submissionDigest: digest, wishText: text,
        ...(origin ? { origin } : {}), ...(displayName ? { wishDisplayName: displayName } : {}),
        state: "pending", createdAt: now, deliveryDeadlineAt });
      transaction.create(statusRef, status);
      transaction.create(inboxRef, { uid, text, displayName, ...(origin ? { origin } : {}), state: "pending", createdAt: now, deliveryDeadlineAt });
      // Lesende Studio-Projektion, noch keine Knuddels-Annahme oder erfundene Position.
      const wishKey = createHash('sha256').update(submissionId).digest('hex');
      transaction.create(db.doc(`liveStudioWishes/${wishKey}`), { submissionId, state: 'pending', position: null,
        text, sourceUpdatedAt: nowMs, active: true, provisional: true,
        ...(origin ? { origin } : {}), ...(displayName ? { displayName } : {}) });
      transaction.set(db.doc('liveStudioWishSync/current'), {
        revision: createHash('sha256').update(JSON.stringify({ submissionId, nowMs, state: 'pending' })).digest('hex'),
      });
      transaction.set(limitRef, { lastAcceptedAt: now });
      return receipt(submissionId, status);
    });
  };
}

module.exports = { createWishSubmission };
