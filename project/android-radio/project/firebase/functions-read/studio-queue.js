'use strict';
const { randomUUID } = require('node:crypto');
const C = require('./studio-contract');
const STATES = new Set(['pending', 'received', 'queued', 'preparing', 'playing', 'done', 'discarded']);
const ACTIONS = new Set(['accept', 'prepare', 'done']);
const HISTORICAL_ACTIONS = new Set(['accept', 'prepare', 'defer', 'playing', 'done', 'discard']);
// Dynamischer Rangindex: logarithmische Updates statt aller nachfolgenden Wünsche.
// Grenze ist ausschließlich der exakte technische Ganzzahlbereich des Indexes.
const ROOT = 2 ** 52;
function bit(n) { let b = 1; while (n % (b * 2) === 0) b *= 2; return b; }
function updateNodes(n) { const result = []; for (; n <= ROOT; n += bit(n)) result.push(n); return result; }
function rankNodes(n) { const result = []; for (; n > 0; n -= bit(n)) result.push(n); return result; }
const wishRef = (db, id) => db.doc('liveStudioWishes/' + C.hash(id));
const ownerRef = (db, id) => db.doc('wishOwners/' + id);
function cleanText(value) {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return C.text(text, 300) && !/(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:de|com|net|org|fm|to|ly)\b)/i.test(text) ? text : null;
}
function createQueue({ db, Timestamp, access, now = Date.now }) {
  const token = (uid, p, s, revision) => C.digest({ uid, protocolEpoch: p?.protocolEpoch ?? null,
    sessionId: s?.sessionId ?? null, authorityEpoch: s?.authorityEpoch ?? null, revision });
  async function nodes(tx, ids) {
    return Promise.all(ids.map(async id => ({ id, ref: db.doc('studioQueueRanks/' + id),
      count: (await tx.get(db.doc('studioQueueRanks/' + id))).data()?.count ?? 0 })));
  }
  async function rank(tx, sequence) { return (await nodes(tx, rankNodes(sequence))).reduce((a, x) => a + x.count, 0); }
  function signal(tx, revision) {
    tx.set(db.doc(C.QUEUE), { revision }, { merge: true });
    tx.set(db.doc('liveStudioWishSync/current'), { revision: String(revision) }, { merge: true });
    tx.set(db.doc('station/current'), { queueRevision: revision }, { merge: true });
  }
  async function activeProtocol(tx) {
    const p = (await tx.get(db.doc(C.PROTOCOL))).data();
    if (p?.authority !== 'studio') C.fail(409, 'session_conflict');
    return p;
  }
  async function submit({ submissionId, uid = null, ownerKey = null, text, displayName = null, origin = null }) {
    const native = origin === 'knuddels';
    if (!C.WISH.test(submissionId) || native !== submissionId.startsWith('knuddels:')
        || native && !C.OWNER.test(ownerKey) || !native && (!uid || typeof uid !== 'string')
        || typeof text !== 'string' || displayName !== null && typeof displayName !== 'string'
        || ![null, 'web', 'android', 'knuddels'].includes(origin)) C.fail(400, 'invalid_request');
    const originalDigest = C.digest({ text, displayName });
    text = cleanText(text); displayName = displayName?.trim() || null;
    const digest = C.digest({ text, displayName });
    const initialSession = (await db.doc(C.BROADCAST).get()).data();
    // Wiederholungsbelege bleiben auch bei späterer Sperre lesbar; neue Annahme nicht.
    const existingOwner = await ownerRef(db, submissionId).get();
    if (!existingOwner.exists && initialSession?.ownerUid && access) await access.account(initialSession.ownerUid);
    return db.runTransaction(async tx => {
      const protocol = await activeProtocol(tx);
      const own = (await tx.get(ownerRef(db, submissionId))).data();
      const blocked = ownerKey ? (await tx.get(db.doc('studioDeletedOwners/' + ownerKey))).exists : false;
      if (blocked) C.fail(403, 'owner_deleted');
      if (own) {
        if (own.uid === uid && (own.ownerKey ?? null) === ownerKey && own.legacyDigestUnknown === true && C.terminal(own.state))
          return { accepted: true, submissionId, state: own.state, position: null, deliveryDeadlineAt: null, serverTime: now(),
            message: 'Der bisherige Wunschabschluss wurde bestätigt.' };
        if (own.uid !== uid || (own.ownerKey ?? null) !== ownerKey ||
            own.submissionDigest !== digest && !(own.imported === true && own.submissionDigest === originalDigest)) C.fail(409, 'request_conflict');
        const wish = (await tx.get(wishRef(db, submissionId))).data();
        if (!wish) C.fail(409, 'request_conflict');
        return { accepted: true, submissionId, state: wish.state, position: wish.active ? await rank(tx, wish.arrivalSequence) : null,
          wishRevision: wish.wishRevision, deliveryDeadlineAt: null, serverTime: now(), message: 'Dein Wunsch ist in der Wunschliste.' };
      }
      const replay = (await tx.get(db.doc('studioWishReplay/' + C.hash(submissionId)))).data();
      if (replay) {
        if (replay.terminal && C.terminal(replay.state) && replay.uid === uid && (replay.ownerKey ?? null) === ownerKey
            && (replay.legacyDigestUnknown === true || replay.submissionDigest === digest))
          return { accepted: true, submissionId, state: replay.state, position: null, deliveryDeadlineAt: null, serverTime: now(),
            message: 'Der bisherige Wunschabschluss wurde bestätigt.' };
        C.fail(409, 'request_conflict');
      }
      if (!text || displayName !== null && !C.text(displayName, 50, true)) C.fail(400, 'invalid_request');
      if (protocol.frozen) C.fail(409, 'migration_frozen');
      const s = (await tx.get(db.doc(C.BROADCAST))).data();
      if (s?.ownerUid !== initialSession?.ownerUid) C.fail(409, 'closed');
      if (s?.state !== 'live' || s.validUntil <= now() || !s.wishboxOpen) C.fail(409, 'closed');
      // Aktuelle Rechte/Nick-/Zielbindung auch bei Annahme prüfen.
      if (access) { const a = await access.read(s.ownerUid, tx); if (a.linkRevision !== s.linkRevision || a.targetBindingRevision !== s.targetBindingRevision) C.fail(409, 'closed'); }
      const meta = (await tx.get(db.doc(C.QUEUE))).data() ?? { revision: 0, nextSequence: 0 };
      const sequence = (meta.nextSequence ?? 0) + 1;
      if (!C.int(sequence) || sequence >= ROOT) C.fail(503, 'unavailable');
      const subject = uid ? 'uid:' + uid : 'owner:' + ownerKey;
      const limit = db.doc('wishSubmitLimits/' + (uid ?? C.hash(subject)));
      const last = C.ms((await tx.get(limit)).data()?.lastAcceptedAt);
      if (!native && last && now() - last < 30000) throw Object.assign(new Error('rate_limited'), {
        status: 429, code: 'rate_limited', retryAfterSeconds: Math.ceil((last + 30000 - now()) / 1000) });
      const updates = await nodes(tx, updateNodes(sequence));
      const position = await rank(tx, sequence - 1) + 1, time = Timestamp.fromMillis(now());
      const wish = { contractVersion: 2, submissionId, text, displayName, origin, state: 'queued', received: false,
        active: true, provisional: false, arrivalSequence: sequence, wishRevision: 1, position,
        sourceUpdatedAt: now(), createdAt: time, updatedAt: time, ...(ownerKey ? { ownerKey } : {}) };
      tx.create(wishRef(db, submissionId), wish);
      tx.create(ownerRef(db, submissionId), { uid, ...(ownerKey ? { ownerKey } : {}), submissionDigest: digest,
        wishText: text, wishDisplayName: displayName, origin, state: 'queued', createdAt: time });
      if (uid) tx.set(db.doc(`users/${uid}/wishStatuses/${submissionId}`), { state: 'queued', position,
        text, wishRevision: 1, createdAt: time, updatedAt: time });
      updates.forEach(x => tx.set(x.ref, { count: x.count + 1 }));
      tx.set(db.doc(C.QUEUE), { nextSequence: sequence }, { merge: true }); signal(tx, meta.revision + 1);
      if (!native) tx.set(limit, { lastAcceptedAt: time });
      return { accepted: true, submissionId, state: 'queued', position, wishRevision: 1,
        deliveryDeadlineAt: null, serverTime: now(), message: 'Dein Wunsch ist in der Wunschliste.' };
    });
  }
  async function ownStatus(id, identity) {
    if (!C.WISH.test(id)) C.fail(400, 'invalid_request');
    return db.runTransaction(async tx => {
      if (identity.ownerKey && (await tx.get(db.doc('studioDeletedOwners/' + identity.ownerKey))).exists) C.fail(403, 'owner_deleted');
      const owner = (await tx.get(ownerRef(db, id))).data();
      if (!owner) {
        const replay = (await tx.get(db.doc('studioWishReplay/' + C.hash(id)))).data();
        if (!replay || (identity.uid ? replay.uid !== identity.uid : replay.ownerKey !== identity.ownerKey)) C.fail(403, 'permission_denied');
        return { submissionId: id, state: replay.visibleUntil > now() ? replay.state : 'discarded', position: null, wishRevision: 0, text: null };
      }
      if (identity.uid ? owner.uid !== identity.uid : owner.ownerKey !== identity.ownerKey) C.fail(403, 'permission_denied');
      if (identity.ownerKey && (await tx.get(db.doc('studioDeletedOwners/' + identity.ownerKey))).exists) C.fail(403, 'owner_deleted');
      const wish = (await tx.get(wishRef(db, id))).data();
      if (!wish) C.fail(404, 'not_found');
      if (C.terminal(wish.state) && (C.ms(wish.expiresAt) || C.ms(owner.expiresAt)) > 0
          && (C.ms(wish.expiresAt) || C.ms(owner.expiresAt)) <= now())
        return { submissionId: id, state: 'discarded', position: null, wishRevision: wish.wishRevision, text: null };
      return { submissionId: id, state: wish.state, position: wish.active ? await rank(tx, wish.arrivalSequence) : null,
        wishRevision: wish.wishRevision, text: wish.active ? wish.text ?? null : null };
    });
  }
  async function action(uid, input) {
    C.request(input);
    if (!C.WISH.test(input.submissionId) || !HISTORICAL_ACTIONS.has(input.action) || !C.int(input.expectedWishRevision)
        || input.beforeSubmissionId != null) C.fail(400, 'invalid_request');
    const ref = db.doc('liveStudioWishCommands/' + C.hash(uid + ':' + input.requestId)), digest = C.digest(input);
    const prior = await ref.get();
    if (prior.exists) { if (prior.data().digest !== digest) C.fail(409, 'request_conflict'); return prior.data().result; }
    if (!ACTIONS.has(input.action)) C.fail(409, 'action_retired');
    await access.account(uid);
    return db.runTransaction(async tx => {
      const receipt = await tx.get(ref);
      if (receipt.exists) { if (receipt.data().digest !== digest) C.fail(409, 'request_conflict'); return receipt.data().result; }
      const p = await activeProtocol(tx); if (p.frozen) C.fail(409, 'migration_frozen');
      const a = await access.read(uid, tx), s = (await tx.get(db.doc(C.BROADCAST))).data();
      if (s?.ownerUid !== uid || s.state !== 'live' || s.validUntil <= now() || s.sessionId !== input.sessionId
          || s.authorityEpoch !== input.authorityEpoch || s.linkRevision !== a.linkRevision || s.targetBindingRevision !== a.targetBindingRevision) C.fail(409, 'session_expired');
      const wish = (await tx.get(wishRef(db, input.submissionId))).data();
      if (!wish?.active || wish.wishRevision !== input.expectedWishRevision) C.fail(409, 'stale_wish');
      if (wish.ownerKey && (await tx.get(db.doc('studioDeletedOwners/' + wish.ownerKey))).exists) C.fail(403, 'owner_deleted');
      const owner = (await tx.get(ownerRef(db, input.submissionId))).data();
      const meta = (await tx.get(db.doc(C.QUEUE))).data();
      const position = await rank(tx, wish.arrivalSequence);
      if (['accept', 'prepare'].includes(input.action) && !['queued', 'received', 'preparing', 'playing'].includes(wish.state)) C.fail(409, 'stale_wish');
      const end = input.action === 'done';
      const updates = end ? await nodes(tx, updateNodes(wish.arrivalSequence)) : [];
      let state = wish.state, received = wish.received === true;
      if (input.action === 'accept') { received = true; if (state === 'queued') state = 'received'; }
      if (input.action === 'prepare' && state !== 'playing') state = 'preparing';
      if (end) state = 'done';
      const next = { ...wish, state, received, active: !end, position: end ? null : position,
        wishRevision: wish.wishRevision + 1, sourceUpdatedAt: now(), updatedAt: Timestamp.fromMillis(now()) };
      if (end) { delete next.text; delete next.displayName; }
      const expiresAt = end ? Timestamp.fromMillis(now() + 7 * 86400000) : null;
      if (end) next.expiresAt = expiresAt;
      const result = { contractVersion: 2, serverTime: now(), requestId: input.requestId, submissionId: input.submissionId,
        action: input.action, state: 'applied', wishRevision: next.wishRevision, queueRevision: meta.revision + 1,
        projectionReady: true, wishActive: next.active };
      tx.set(wishRef(db, input.submissionId), next);
      if (owner?.uid) tx.set(db.doc(`users/${owner.uid}/wishStatuses/${input.submissionId}`), { state, position: next.position,
        wishRevision: next.wishRevision, updatedAt: next.updatedAt, ...(end ? { text: null, expiresAt } : {}) }, { merge: true });
      tx.set(ownerRef(db, input.submissionId), { state, ...(end ? { wishText: null, wishDisplayName: null, expiresAt } : {}) }, { merge: true });
      if (end) tx.set(db.doc('studioWishReplay/' + C.hash(input.submissionId)), { terminal: true, state,
        uid: owner?.uid ?? null, ownerKey: wish.ownerKey ?? null, submissionDigest: owner?.submissionDigest ?? null,
        legacyDigestUnknown: owner?.legacyDigestUnknown === true, visibleUntil: now() + 7 * 86400000 });
      updates.forEach(x => tx.set(x.ref, { count: x.count - 1 })); signal(tx, meta.revision + 1);
      tx.create(ref, { uid, requestId: input.requestId, digest, result, state: 'applied', createdAt: now(),
        deleteAfter: Timestamp.fromMillis(now() + 7 * 86400000) });
      return result;
    });
  }
  async function page(uid, input) {
    if (!access) C.fail(403, 'permission_denied');
    if (input.knownQueueToken !== undefined && input.knownQueueToken !== null && !C.OWNER.test(input.knownQueueToken)) C.fail(400, 'invalid_request');
    await access.account(uid);
    let cursor = null;
    if (input.cursor != null) {
      if (!C.UUID.test(input.cursor)) C.fail(400, 'invalid_request');
      cursor = (await db.doc('studioCursors/' + input.cursor).get()).data();
      if (cursor?.kind !== 'queue' || cursor.uid !== uid) C.fail(409, 'revision_conflict');
    }
    return db.runTransaction(async tx => {
      const p = await activeProtocol(tx), meta = (await tx.get(db.doc(C.QUEUE))).data() ?? { revision: 0 };
      const a = await access.read(uid, tx), s = (await tx.get(db.doc(C.BROADCAST))).data();
      if (s?.ownerUid !== uid || s.state !== 'live' || s.validUntil <= now() ||
          s.linkRevision !== a.linkRevision || s.targetBindingRevision !== a.targetBindingRevision) C.fail(403, 'permission_denied');
      if (cursor && (cursor.revision !== meta.revision || cursor.protocolEpoch !== p.protocolEpoch)) C.fail(409, 'revision_conflict');
      const queueToken = token(uid, p, s, meta.revision);
      if (!cursor && input.knownQueueToken === queueToken) return { contractVersion: 2, serverTime: now(), queueRevision: meta.revision,
        queueToken, unchanged: true, items: [], nextCursor: null, complete: true };
      let query = db.collection('liveStudioWishes').where('active', '==', true).orderBy('arrivalSequence', 'asc');
      if (cursor) query = query.startAfter(cursor.after);
      const rows = (await tx.get(query.limit(51))).docs, complete = rows.length <= 50;
      const selected = rows.slice(0, 50), base = cursor?.position ?? 0;
      const items = selected.map((x, i) => { const w = x.data(); return { submissionId: w.submissionId, text: w.text ?? null,
        displayName: w.displayName ?? null, origin: w.origin ?? null, state: w.state, received: w.received === true,
        wishRevision: w.wishRevision, arrivalSequence: w.arrivalSequence, position: base + i + 1 }; });
      const nextCursor = complete ? null : randomUUID();
      if (nextCursor) tx.create(db.doc('studioCursors/' + nextCursor), { kind: 'queue', uid, protocolEpoch: p.protocolEpoch,
        revision: meta.revision, after: items.at(-1).arrivalSequence, position: base + items.length,
        expiresAt: Timestamp.fromMillis(now() + 86400000) });
      return { contractVersion: 2, serverTime: now(), queueRevision: meta.revision, queueToken, unchanged: false, items, nextCursor, complete };
    });
  }
  async function status(uid, ids = []) {
    if (!Array.isArray(ids) || ids.length > 20 || ids.some(id => !C.UUID.test(id))) C.fail(400, 'invalid_request');
    const commands = await Promise.all(ids.map(id => db.doc('liveStudioWishCommands/' + C.hash(uid + ':' + id)).get()));
    const accountActive = await access.account(uid).then(() => true).catch(() => false);
    const { s, rights, p, revision } = await db.runTransaction(async tx => {
      const s = (await tx.get(db.doc(C.BROADCAST))).data(), p = (await tx.get(db.doc(C.PROTOCOL))).data();
      const revision = (await tx.get(db.doc(C.QUEUE))).data()?.revision ?? 0;
      const rights = await access.read(uid, tx).catch(() => null);
      return { s, p, revision, rights };
    });
    const projected = await Promise.all(commands.filter(x => x.exists).map(async snapshot => {
      const value = snapshot.data();
      if (value.result) return value.result;
      const wish = value.submissionId ? (await wishRef(db, value.submissionId).get()).data() : null;
      return { requestId: value.requestId, submissionId: value.submissionId, action: value.action,
        state: value.state === 'applied' ? 'applied' : 'rejected', reason: value.reason ?? (value.state === 'applied' ? null : 'legacy_authority_changed'),
        projectionReady: !!wish?.migrationDigest, wishActive: wish ? wish.active : null,
        wishRevision: wish?.wishRevision ?? 0, queueRevision: revision };
    }));
    const available = accountActive && p?.authority === 'studio' && !!rights && s?.ownerUid === uid && s.state === 'live'
      && s.validUntil > now() && s.linkRevision === rights.linkRevision && s.targetBindingRevision === rights.targetBindingRevision;
    return { contractVersion: 2, serverTime: now(), available, queueRevision: revision,
      queueToken: available ? token(uid, p, s, revision) : null, commands: projected };
  }
  return { submit, action, page, status, ownStatus, rank, nodes, signal };
}
module.exports = { createQueue, cleanText, updateNodes, rankNodes, STATES, ROOT, wishRef, ownerRef };
