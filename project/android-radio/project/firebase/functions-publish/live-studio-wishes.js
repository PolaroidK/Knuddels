"use strict";

const { createHash } = require("node:crypto");
const STATES = new Set(["pending", "received", "queued", "preparing", "playing", "done", "discarded"]);
const terminal = (state) => state === "done" || state === "discarded";
const key = (value) => createHash("sha256").update(value).digest("hex");
function failure(status, code) { return Object.assign(new Error(code), { status, code }); }

function parseEvent(rawBody) {
  if (!Buffer.isBuffer(rawBody)) throw failure(400, "invalid-event");
  if (rawBody.length > 128000) throw failure(413, "payload-too-large");
  let event;
  try { event = JSON.parse(rawBody.toString("utf8")); } catch { throw failure(400, "invalid-event"); }
  const id = (value) => typeof value === "string" && value.length > 0 && value.length <= 256
    && !/[\u0000-\u001f\u007f]/u.test(value);
  if (!event || event.schemaVersion !== 1 || !id(event.eventId)
      || !Number.isSafeInteger(event.sourceUpdatedAt) || event.sourceUpdatedAt <= 0
      || !Array.isArray(event.wishUpdates) || event.wishUpdates.length > 100) throw failure(400, "invalid-event");
  const ids = new Set();
  const wishUpdates = event.wishUpdates.map((wish) => {
    if (!wish || !id(wish.submissionId) || ids.has(wish.submissionId) || !STATES.has(wish.state)
        || !(wish.position === null || (Number.isSafeInteger(wish.position) && wish.position > 0))
        || (wish.text !== undefined && (typeof wish.text !== "string" || !wish.text.trim()
          || wish.text.length > 300 || /[\u0000-\u001f\u007f]/u.test(wish.text)))
        || (wish.origin !== undefined && !["web", "android", "knuddels"].includes(wish.origin))
        || (wish.displayName !== undefined && wish.displayName !== null && (typeof wish.displayName !== "string"
          || wish.displayName.length > 50 || /[\u0000-\u001f\u007f]/u.test(wish.displayName)))) throw failure(400, "invalid-event");
    ids.add(wish.submissionId);
    return { submissionId: wish.submissionId, state: wish.state, position: wish.position,
      ...(!terminal(wish.state) && wish.text !== undefined ? { text: wish.text } : {}),
      ...(!terminal(wish.state) && wish.origin !== undefined ? { origin: wish.origin } : {}),
      ...(!terminal(wish.state) && wish.displayName !== undefined ? { displayName: wish.displayName } : {}) };
  });
  return { schemaVersion: 1, eventId: event.eventId, sourceUpdatedAt: event.sourceUpdatedAt, wishUpdates };
}

function nextWish(previous, wish, version) {
  if (previous && !previous.provisional && previous.sourceUpdatedAt > version) return null;
  const next = { submissionId: wish.submissionId, state: wish.state,
    position: terminal(wish.state) ? null : wish.position, sourceUpdatedAt: version,
    active: !terminal(wish.state),
    ...(!terminal(wish.state) && (wish.text !== undefined || previous?.text)
      ? { text: wish.text ?? previous.text } : {}),
    ...(!terminal(wish.state) && (wish.origin !== undefined || previous?.origin)
      ? { origin: wish.origin ?? previous.origin } : {}),
    ...(!terminal(wish.state) && (wish.displayName !== undefined || previous?.displayName)
      ? { displayName: wish.displayName !== undefined ? wish.displayName : previous.displayName } : {}) };
  if (!previous?.provisional && previous?.sourceUpdatedAt === version) {
    if (previous.state !== next.state || previous.position !== next.position
        || (wish.text !== undefined && previous.text !== next.text)
        || (wish.origin !== undefined && previous.origin !== next.origin)
        || (wish.displayName !== undefined && previous.displayName !== next.displayName)) throw failure(409, "version-conflict");
    return null;
  }
  return next;
}

async function applyEvent(database, event) {
  const eventRef = database.collection("liveStudioWishEvents").doc(key(event.eventId));
  const digest = key(JSON.stringify(event));
  const refs = event.wishUpdates.map((wish) => database.collection("liveStudioWishes").doc(key(wish.submissionId)));
  await database.runTransaction(async (transaction) => {
    if ((await transaction.get(database.doc('studioProtocol/current'))).data()?.authority === 'studio') return;
    const receipt = await transaction.get(eventRef);
    if (receipt.exists) {
      if (receipt.data().digest !== digest) throw failure(409, "event-conflict");
      return;
    }
    // Alle Lesezugriffe erfolgen vor dem ersten Schreibzugriff.
    const snapshots = refs.length ? await transaction.getAll(...refs) : [];
    const changes = event.wishUpdates.map((wish, index) => nextWish(snapshots[index].data(), wish, event.sourceUpdatedAt));
    changes.forEach((wish, index) => { if (wish) transaction.set(refs[index], wish); });
    if (changes.some(Boolean)) transaction.set(database.doc("liveStudioWishSync/current"), { revision: digest });
    // Endzustände bleiben ohne Text als Aktualitätsmarker erhalten.
    transaction.create(eventRef, { digest, sourceUpdatedAt: event.sourceUpdatedAt });
  });
}

module.exports = { parseEvent, nextWish, applyEvent };
