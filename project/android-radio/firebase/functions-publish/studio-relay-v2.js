'use strict';
const { randomUUID } = require('node:crypto');
const C = require('./studio-contract');
const { wishRef, ownerRef, updateNodes } = require('./studio-queue');
const { createStudioAccess } = require('./studio-access');
// Signierte Anfragen gelten 45 Sekunden; Wiederholungen brauchen deshalb nur kurzlebige Belege.
const REPLAY_MS = 3600000;
// Der Ereigniscursor wird im Leerlauf wiederverwendet und rechtzeitig vor seinem Ablauf erneuert.
const CURSOR_MS = 86400000, CURSOR_RENEW_MS = CURSOR_MS / 2;
function createRelayV2({ db, Timestamp, auth, permissions, queue, migration, now = Date.now }) {
  const access = createStudioAccess({ db, auth, permissions });
  async function currentStation(protocol, previous) {
    let s = (await db.doc(C.BROADCAST).get()).data();
    if (s?.state === 'live') {
      try {
        await access.account(s.ownerUid); const current = await access.read(s.ownerUid);
        if (current.linkRevision !== s.linkRevision || current.targetBindingRevision !== s.targetBindingRevision) throw Error('binding_changed');
      } catch { s = { ...s, state: 'expired' }; }
    }
    return C.publicStation(s, protocol ?? {}, previous, now());
  }
  function list(value, max) { if (!Array.isArray(value) || value.length > max) C.fail(400, 'invalid_request'); return value; }
  async function ownStatuses(queries, transportId) {
    const result = [];
    for (const q of queries) {
      try {
        if (!C.object(q) || !C.OWNER.test(q.ownerKey) || !C.text(q.submissionId, 256)) C.fail(400, 'invalid_request');
        const alias = (await db.doc('studioWishAliases/' + C.hash(transportId + ':' + q.submissionId)).get()).data();
        const { text, ...status } = await queue.ownStatus(alias?.submissionId ?? q.submissionId, { ownerKey: q.ownerKey });
        result.push({ ...status, submissionId: q.submissionId });
      } catch (e) { result.push({ submissionId: C.text(q?.submissionId, 256) ? q.submissionId : null,
        state: null, position: null, error: ['permission_denied', 'owner_deleted', 'not_found', 'invalid_request'].includes(e.code) ? e.code : 'unavailable' }); }
    }
    return result;
  }
  async function erase(ownerKey, requestId) {
    if (!C.OWNER.test(ownerKey) || !C.UUID.test(requestId)) C.fail(400, 'invalid_request');
    const ref = db.doc('studioOwnerDeletions/' + C.hash(requestId)), digest = C.digest({ ownerKey, requestId });
    const done = await db.runTransaction(async tx => {
      const receipt = (await tx.get(ref)).data();
      if (receipt && receipt.digest !== digest) C.fail(409, 'request_conflict');
      if (receipt?.applied) return true;
      tx.set(db.doc('studioDeletedOwners/' + ownerKey), { blocked: true, createdAt: now() }, { merge: true });
      tx.set(ref, { digest, requestId, ownerKey, applied: false }, { merge: true }); return false;
    });
    if (done) return { requestId, applied: true };
    // Begrenzte Fortsetzung; dauerhafte Ownersperre gilt bereits vor dem ersten Löschschritt.
    const candidates = await db.collection('liveStudioWishes').where('ownerKey', '==', ownerKey).limit(10).get();
    for (const doc of candidates.docs) await db.runTransaction(async tx => {
      const w = (await tx.get(doc.ref)).data();
      if (w?.ownerKey !== ownerKey) return;
      const meta = (await tx.get(db.doc(C.QUEUE))).data() ?? { revision: 0 };
      const updates = w.active ? await queue.nodes(tx, updateNodes(w.arrivalSequence)) : [];
      const owner = await tx.get(ownerRef(db, w.submissionId));
      tx.set(doc.ref, { submissionId: w.submissionId, active: false, state: 'discarded', erased: true,
        arrivalSequence: w.arrivalSequence, wishRevision: (w.wishRevision ?? 0) + 1, position: null });
      tx.set(db.doc('studioWishReplay/' + C.hash(w.submissionId)), { erased: true });
      if (owner.exists) tx.delete(owner.ref);
      updates.forEach(x => tx.set(x.ref, { count: x.count - 1 })); queue.signal(tx, meta.revision + 1);
    });
    const remaining = await db.collection('liveStudioWishes').where('ownerKey', '==', ownerKey).limit(1).get();
    const staged = await db.collection('studioImportWishes').where('ownerKey', '==', ownerKey).limit(10).get();
    for (const doc of staged.docs) await db.runTransaction(async tx => {
      const w = (await tx.get(doc.ref)).data();
      if (w?.ownerKey === ownerKey) tx.set(doc.ref, { migrationId: w.migrationId, submissionId: w.submissionId, digest: w.digest, erased: true });
    });
    const pendingStage = await db.collection('studioImportWishes').where('ownerKey', '==', ownerKey).limit(1).get();
    let pendingTechnical = false;
    for (const name of ['studioWishReplay', 'studioImportedReceipts']) {
      const records = await db.collection(name).where('ownerKey', '==', ownerKey).limit(10).get();
      for (const record of records.docs) await db.runTransaction(async tx => {
        const value = (await tx.get(record.ref)).data();
        if (value?.ownerKey !== ownerKey) return;
        const minimal = name === 'studioWishReplay' ? { erased: true } : {
          kind: value.kind, id: value.id, submissionId: value.submissionId, digest: value.digest,
          result: { erased: true }, migrationId: value.migrationId };
        tx.set(record.ref, minimal);
      });
      if (!(await db.collection(name).where('ownerKey', '==', ownerKey).limit(1).get()).empty) pendingTechnical = true;
    }
    const applied = remaining.empty && pendingStage.empty && !pendingTechnical;
    if (applied) await ref.set({ digest, requestId, applied: true });
    return { requestId, applied };
  }
  async function roster(cursorId, protocol) {
    const cacheRef = cursorId && C.UUID.test(cursorId) ? db.doc('studioCursorPages/roster-' + cursorId) : null;
    const cached = cacheRef ? (await cacheRef.get()).data() : null;
    if (cached && cached.protocolEpoch === protocol.protocolEpoch && cached.result.validUntil > now()) return cached.result;
    let cursor = null, reset = false;
    if (cursorId != null) {
      cursor = C.UUID.test(cursorId) ? (await db.doc('studioCursors/' + cursorId).get()).data() : null;
      if (cursor?.kind !== 'roster' || cursor.protocolEpoch !== protocol.protocolEpoch || cursor.validUntil <= now()) { cursor = null; reset = true; }
    }
    // Keine feste DJ-Gesamtgrenze; private Quellen paginiert lesen, öffentliche Nicks projizieren.
    const nicks = []; let after = null;
    for (;;) {
      let q = db.collection('djKnuddelsLinks').orderBy('__name__', 'asc').limit(100);
      if (after) q = q.startAfter(after);
      const page = await q.get();
      for (const doc of page.docs) {
        const link = doc.data(), uid = doc.id;
        if (!(await permissions.get(uid)).djBroadcast || !C.text(link.nick, 50)) continue;
        try { if ((await auth.getUser(uid)).disabled) continue; } catch { continue; }
        const normalized = link.nick.trim().normalize('NFC').toLowerCase();
        const index = (await db.doc('djKnuddelsNickIndex/' + C.hash(normalized)).get()).data();
        if (index?.uid === uid && index.revision === link.revision) nicks.push({ nick: link.nick, normalized });
      }
      if (page.docs.length < 100) break;
      after = page.docs.at(-1);
    }
    nicks.sort((a, b) => a.normalized < b.normalized ? -1 : a.normalized > b.normalized ? 1 : 0);
    const revision = C.digest(nicks);
    if (cursor && cursor.revision !== revision) { cursor = null; reset = true; }
    const snapshotAt = cursor?.snapshotAt ?? now(), snapshotId = cursor?.snapshotId ?? randomUUID();
    const offset = cursor?.offset ?? 0, items = nicks.slice(offset, offset + 50).map(({ nick }) => ({ nick }));
    const complete = offset + items.length >= nicks.length, nextCursor = complete ? null : randomUUID();
    const validUntil = snapshotAt + 45000;
    if (nextCursor) await db.doc('studioCursors/' + nextCursor).set({ kind: 'roster', protocolEpoch: protocol.protocolEpoch,
      snapshotAt, snapshotId, revision, validUntil, offset: offset + items.length,
      expiresAt: Timestamp.fromMillis(now() + REPLAY_MS) });
    const result = { snapshotId, revision, snapshotAt, validUntil, items, nextCursor, complete, ...(reset ? { cursorReset: true } : {}) };
    if (cacheRef) return db.runTransaction(async tx => {
      const old = (await tx.get(cacheRef)).data();
      if (old && old.protocolEpoch === protocol.protocolEpoch && old.result.validUntil > now()) return old.result;
      tx.set(cacheRef, { protocolEpoch: protocol.protocolEpoch, result, expiresAt: Timestamp.fromMillis(now() + REPLAY_MS) }); return result;
    });
    return result;
  }
  async function events(cursorId, protocol) {
    const cacheRef = cursorId && C.UUID.test(cursorId) ? db.doc('studioCursorPages/event-' + cursorId) : null;
    const cached = cacheRef ? (await cacheRef.get()).data() : null;
    if (cached?.protocolEpoch === protocol.protocolEpoch) return cached.result;
    let cursor = cursorId && C.UUID.test(cursorId) ? (await db.doc('studioCursors/' + cursorId).get()).data() : null;
    const reset = !!cursorId && (cursor?.kind !== 'event' || cursor.protocolEpoch !== protocol.protocolEpoch);
    if (!cursor || reset) cursor = { after: protocol.eventSeq ?? 0 };
    const page = await db.collection('studioBroadcastEvents').orderBy('eventSeq', 'asc').startAfter(cursor.after).limit(10).get();
    // Ohne neues Ereignis bleibt derselbe Cursor gültig: kein Schreibvorgang je Abfrage.
    if (cursorId && !reset && page.empty && C.ms(cursor.expiresAt) - now() > CURSOR_RENEW_MS)
      return { broadcastEvents: [], eventCursor: cursorId };
    const broadcastEvents = page.docs.map(x => x.data()).filter(x => now() - x.createdAt <= 45000);
    const eventCursor = randomUUID();
    await db.doc('studioCursors/' + eventCursor).set({ kind: 'event', protocolEpoch: protocol.protocolEpoch,
      after: page.docs.at(-1)?.data().eventSeq ?? cursor.after, expiresAt: Timestamp.fromMillis(now() + CURSOR_MS) });
    const result = { broadcastEvents, eventCursor, ...(reset ? { cursorReset: true } : {}) };
    if (cacheRef) return db.runTransaction(async tx => {
      const old = (await tx.get(cacheRef)).data(); if (old?.protocolEpoch === protocol.protocolEpoch) return old.result;
      tx.set(cacheRef, { protocolEpoch: protocol.protocolEpoch, result, expiresAt: Timestamp.fromMillis(now() + REPLAY_MS) }); return result;
    });
    return result;
  }
  async function handle(input) {
    C.request(input);
    if (!C.text(input.transportId, 128)) C.fail(400, 'invalid_request');
    const replyRef = db.doc('studioRelayReplies/' + C.hash(input.transportId + ':' + input.requestId));
    const cached = (await replyRef.get()).data();
    if (cached) {
      if (cached.digest !== C.digest(input)) C.fail(409, 'request_conflict');
      return { ...cached.result, serverTime: now(), ownWishStatuses: await ownStatuses(input.ownWishQueries, input.transportId), station: await currentStation(
        (await db.doc(C.PROTOCOL).get()).data(), (await db.doc('station/current').get()).data()) };
    }
    const submissions = list(input.wishSubmissions, 10), queries = list(input.ownWishQueries, 20), deletions = list(input.ownerDeletions, 10);
    // Permanente Löschsperren haben Vorrang vor Importen und allen Seitenbezügen.
    const deletionReceipts = [];
    for (const d of deletions) deletionReceipts.push(await erase(d.ownerKey, d.requestId));
    let migrationReceipt;
    const bridge = (await db.doc('studioMigrationBridge/current').get()).data();
    if (input.migrationChunk !== undefined) {
      const chunk = input.migrationChunk;
      try {
        if (!C.object(chunk) || !migration || !['importing', 'frozen'].includes(bridge?.phase) || bridge.sourceNamespace !== input.transportId || chunk.sourceNamespace !== input.transportId
            || chunk.migrationId !== bridge.migrationId || !Array.isArray(chunk.approvedTargetBindings)
            || chunk.approvedTargetBindings.length) C.fail(403, 'permission_denied');
        const result = await migration.importChunk(chunk);
        migrationReceipt = { migrationId: result.migrationId, sourceRevision: chunk.sourceRevision,
          chunkIndex: result.chunkIndex, digest: result.digest, accepted: true };
      } catch (error) {
        const code = ['invalid_request', 'permission_denied', 'request_conflict', 'session_conflict', 'migration_frozen',
          'incomplete_import', 'terminal_conflict', 'target_binding_changed'].includes(error.code) ? error.code : 'unavailable';
        migrationReceipt = { migrationId: C.text(chunk?.migrationId, 128) ? chunk.migrationId : null,
          sourceRevision: C.text(chunk?.sourceRevision, 128) ? chunk.sourceRevision : null,
          chunkIndex: C.int(chunk?.chunkIndex) ? chunk.chunkIndex : null,
          digest: C.object(chunk) ? C.digest(chunk) : null, accepted: false, error: code };
      }
    }
    // Individuelle dauerhafte Ergebnisse werden vor jedem Cursorabgleich bearbeitet.
    const wishReceipts = [];
    for (const w of submissions) {
      try {
        const alias = C.text(w.submissionId, 256) ? (await db.doc('studioWishAliases/' + C.hash(input.transportId + ':' + w.submissionId)).get()).data() : null;
        const result = await queue.submit({ ...w, submissionId: alias?.submissionId ?? w.submissionId, origin: 'knuddels' });
        wishReceipts.push({ ...result, submissionId: w.submissionId, error: null });
      }
      catch (e) { if (!e.status) throw e; wishReceipts.push({ submissionId: w.submissionId, accepted: false, state: null, position: null, error: e.code }); }
    }
    const ownWishStatuses = await ownStatuses(queries, input.transportId);
    const protocol = (await db.doc(C.PROTOCOL).get()).data();
    if (protocol?.authority !== 'studio' && !['importing', 'frozen'].includes(bridge?.phase)
        && !deletionReceipts.length && input.migrationChunk === undefined) C.fail(409, 'session_conflict');
    const previous = (await db.doc('station/current').get()).data() ?? {};
    // Bereits laufende 447-Pakete dürfen alte Anzeige-/Lauftextfelder mitsenden.
    // Sie werden toleriert, verleihen Knuddels aber keine zentrale Schreibautorität.
    const station = await currentStation(protocol, previous);
    const eventPage = protocol?.authority === 'studio' ? await events(input.eventCursor, protocol) : { broadcastEvents: [], eventCursor: null };
    const nickAccessPage = protocol?.authority === 'studio' ? await roster(input.nickAccessCursor, protocol)
      : { snapshotId: randomUUID(), revision: C.digest([]), snapshotAt: now(), validUntil: now(), items: [], nextCursor: null, complete: false };
    const result = { contractVersion: 2, accepted: true, serverTime: now(), station, wishReceipts, ownWishStatuses,
      deletionReceipts, ...eventPage, nickAccessPage,
      ...(migrationReceipt ? { migrationReceipt } : {}),
      ...(['importing', 'frozen'].includes(bridge?.phase) && bridge.sourceNamespace === input.transportId ? {
        migrationPreparation: { migrationId: bridge.migrationId, sourceNamespace: bridge.sourceNamespace, phase: bridge.phase } } : {}) };
    const json = JSON.stringify(result);
    if (json.length > 32768 || Buffer.byteLength(json, 'utf8') > 32768) C.fail(503, 'reply_too_large');
    // Nur Anfragen mit Aufträgen brauchen einen Wiederholungsbeleg; reine Abfragen werden neu beantwortet.
    const mutating = submissions.length > 0 || deletions.length > 0 || input.migrationChunk !== undefined;
    if (mutating && deletionReceipts.every(x => x.applied) && migrationReceipt?.accepted !== false)
      await replyRef.set({ digest: C.digest(input), result, expiresAt: Timestamp.fromMillis(now() + REPLAY_MS) });
    return result;
  }
  return { handle, erase, roster, events };
}
module.exports = { createRelayV2 };
