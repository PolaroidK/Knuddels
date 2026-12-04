'use strict';
const { randomUUID } = require('node:crypto');
const C = require('./studio-contract');
const { STATES, updateNodes, wishRef, ownerRef, ROOT } = require('./studio-queue');
const migrationRef = (db, id) => db.doc('studioMigrations/' + C.hash(id));
// Ausschließlich explizit vom Inhaber aufgerufener Fachkern; kein produktiver Auto-Trigger.
function createMigration({ db, Timestamp, queue, now = Date.now }) {
  function id(value) { if (!C.text(value, 128) || value.includes('/')) C.fail(400, 'invalid_request'); }
  async function importChunk(input) {
    C.version(input); id(input.migrationId); id(input.sourceNamespace);
    if (!C.int(input.chunkIndex) || typeof input.finalChunk !== 'boolean' || !C.text(input.sourceRevision, 128)
        || !['wishes', 'aliases', 'receipts', 'approvedTargetBindings'].every(k => Array.isArray(input[k]))
        || Buffer.byteLength(C.canonical(input), 'utf8') > 128000) C.fail(400, 'invalid_request');
    const ref = migrationRef(db, input.migrationId), chunkRef = ref.collection('chunks').doc(String(input.chunkIndex));
    const digest = C.digest(input);
    await db.runTransaction(async tx => {
      const [run, old, protocol] = await Promise.all([ref, chunkRef, db.doc(C.PROTOCOL)].map(x => tx.get(x)));
      if (old.exists && old.data().digest !== digest) C.fail(409, 'request_conflict');
      if (run.exists && (run.data().sourceNamespace !== input.sourceNamespace || run.data().sourceRevision !== input.sourceRevision)) C.fail(409, 'request_conflict');
      if (protocol.data()?.authority === 'studio' && protocol.data()?.migrationId !== input.migrationId) C.fail(409, 'session_conflict');
      if (run.exists && run.data().phase !== 'importing' && !old.exists) C.fail(409, 'migration_frozen');
      if (!run.exists) tx.create(ref, { migrationId: input.migrationId, phase: 'importing', sourceNamespace: input.sourceNamespace,
        sourceRevision: input.sourceRevision, createdAt: now() });
      if (!old.exists) tx.create(chunkRef, { digest, state: 'pending', chunkIndex: input.chunkIndex, finalChunk: input.finalChunk });
    });
    // Jede Zeile separat: Teilabbruch ist wiederholbar, keine feste Gesamtmengengrenze.
    for (const wish of input.wishes) {
      if (!C.WISH.test(wish.submissionId) || !STATES.has(wish.state) || ![null, 'web', 'android', 'knuddels'].includes(wish.origin)
          || wish.ownerKey !== null && !C.OWNER.test(wish.ownerKey) || !C.int(wish.arrivalSequence) || wish.arrivalSequence < 1
          || wish.arrivalSequence >= ROOT || !C.int(wish.wishRevision) || wish.wishRevision < 1 || typeof wish.received !== 'boolean'
          || !C.terminal(wish.state) && typeof wish.text !== 'string'
          || wish.displayName !== null && typeof wish.displayName !== 'string') C.fail(400, 'invalid_request');
      const stageRef = db.doc('studioImportWishes/' + C.hash(input.migrationId + ':' + wish.submissionId));
      await db.runTransaction(async tx => {
        const old = (await tx.get(stageRef)).data();
        const blocked = wish.ownerKey ? (await tx.get(db.doc('studioDeletedOwners/' + wish.ownerKey))).exists : false;
        const fingerprint = C.digest(wish);
        if (old && old.digest !== fingerprint) C.fail(409, 'request_conflict');
        if (blocked) { tx.set(stageRef, { migrationId: input.migrationId, submissionId: wish.submissionId, digest: fingerprint, erased: true }); return; }
        if (!old) tx.create(stageRef, { migrationId: input.migrationId, digest: fingerprint, ...wish });
      });
    }
    for (const alias of input.aliases) {
      if (!C.text(alias.alias, 256) || !C.WISH.test(alias.submissionId)) C.fail(400, 'invalid_request');
      await immutable(db.doc('studioWishAliases/' + C.hash(input.sourceNamespace + ':' + alias.alias)), { ...alias, migrationId: input.migrationId });
    }
    for (const receipt of input.receipts) {
      const receiptOwner = receipt.ownerKey ?? receipt.result?.ownerKey ?? null;
      const terminalState = receipt.result?.state ?? receipt.result?.outcome;
      const legacyTerminal = ['replay', 'terminal'].includes(receipt.kind)
        && (receipt.result?.textDigest === null || receipt.digest === null)
        && (receiptOwner === null || C.OWNER.test(receiptOwner)) && C.terminal(terminalState);
      if (!['delivery', 'terminal', 'replay', 'action'].includes(receipt.kind) || !C.text(receipt.id, 256)
          || !C.WISH.test(receipt.submissionId) || !C.OWNER.test(receipt.digest) && !legacyTerminal || !C.object(receipt.result)) C.fail(400, 'invalid_request');
      const blocked = receiptOwner ? (await db.doc('studioDeletedOwners/' + receiptOwner).get()).exists : false;
      await immutable(db.doc('studioImportedReceipts/' + C.hash(input.sourceNamespace + ':' + receipt.kind + ':' + receipt.id)),
        blocked ? { kind: receipt.kind, id: receipt.id, submissionId: receipt.submissionId, digest: receipt.digest,
          result: { erased: true }, migrationId: input.migrationId } : { ...receipt, ...(receiptOwner ? { ownerKey: receiptOwner } : {}), migrationId: input.migrationId });
      if (legacyTerminal && !blocked) await immutable(db.doc('studioWishReplay/' + C.hash(receipt.submissionId)), {
        terminal: true, state: terminalState, uid: null, ownerKey: receiptOwner, legacyDigestUnknown: true, visibleUntil: now() + 7 * 86400000 });
      if (legacyTerminal) await db.runTransaction(async tx => {
        const stageRef = db.doc('studioImportWishes/' + C.hash(input.migrationId + ':' + receipt.submissionId));
        const previous = (await tx.get(stageRef)).data();
        if (previous && !previous.erased && !C.terminal(previous.state)) C.fail(409, 'terminal_conflict');
        if (!previous) tx.create(stageRef, { migrationId: input.migrationId, submissionId: receipt.submissionId,
          digest: C.digest(receipt), ...(blocked ? { erased: true } : { ownerKey: receiptOwner, state: terminalState,
            origin: null, position: null, received: false, arrivalSequence: 0, wishRevision: 1, legacyDigestUnknown: true,
            text: null, displayName: null }) });
      });
    }
    for (const binding of input.approvedTargetBindings) {
      id(binding.uid);
      const snap = await db.doc(`users/${binding.uid}/profiles/account/djAccess/server`).get();
      if (C.targetVersion(snap) !== binding.targetBindingRevision) C.fail(409, 'target_binding_changed');
      await immutable(ref.collection('targets').doc(binding.uid), { targetBindingRevision: binding.targetBindingRevision,
        targetHash: C.targetHash(snap.data()) });
    }
    await chunkRef.set({ state: 'complete' }, { merge: true });
    return { migrationId: input.migrationId, chunkIndex: input.chunkIndex, digest, applied: true };
  }
  async function immutable(ref, value) {
    return db.runTransaction(async tx => {
      const old = (await tx.get(ref)).data();
      const semantic = item => { const { migrationId, visibleUntil, ...rest } = item; return rest; };
      if (old && C.digest(semantic(old)) !== C.digest(semantic(value))) C.fail(409, 'request_conflict');
      if (!old) tx.create(ref, value);
    });
  }
  async function freeze(migrationId) {
    const ref = migrationRef(db, migrationId);
    return db.runTransaction(async tx => {
      const run = (await tx.get(ref)).data();
      const protocol = (await tx.get(db.doc(C.PROTOCOL))).data();
      if (!run || !['importing', 'frozen', 'verified'].includes(run.phase) || protocol?.authority === 'studio') C.fail(409, 'session_conflict');
      tx.set(db.doc(C.PROTOCOL), { contractVersion: 2, authority: 'legacy', frozen: true, migrationId }, { merge: true });
      tx.set(ref, { phase: 'frozen', frozenAt: run.frozenAt ?? now() }, { merge: true }); return { migrationId, frozen: true };
    });
  }
  async function stagePending(migrationId) {
    const ref = migrationRef(db, migrationId), run = (await ref.get()).data();
    if (run?.phase !== 'frozen') C.fail(409, 'migration_frozen');
    const last = await db.collection('studioImportWishes').where('migrationId', '==', migrationId).orderBy('arrivalSequence', 'desc').limit(1).get();
    await ref.set({ pendingNextSequence: run.pendingNextSequence ?? last.docs[0]?.data().arrivalSequence ?? 0 }, { merge: true });
    let after;
    for (;;) {
      let q = db.collection('pendingWishes').orderBy('createdAt', 'asc').limit(50);
      if (after) q = q.startAfter(after);
      const page = await q.get();
      for (const doc of page.docs) await db.runTransaction(async tx => {
        const state = (await tx.get(ref)).data(), pending = (await tx.get(doc.ref)).data();
        const stageRef = db.doc('studioImportWishes/' + C.hash(migrationId + ':' + doc.id));
        if ((await tx.get(stageRef)).exists) return;
        const owner = (await tx.get(ownerRef(db, doc.id))).data();
        if (!pending || !owner || pending.uid !== owner.uid || !owner.uid || !C.WISH.test(doc.id)) C.fail(409, 'incomplete_import');
        const active = owner.state === 'pending' && !owner.failureReason && C.ms(pending.deliveryDeadlineAt) > state.frozenAt;
        const value = { submissionId: doc.id, ownerKey: null, origin: ['web', 'android'].includes(pending.origin) ? pending.origin : null,
          text: active ? pending.text : null, displayName: active ? pending.displayName ?? null : null,
          state: active ? 'queued' : 'discarded', legacyState: owner.state, position: null, received: false,
          arrivalSequence: state.pendingNextSequence + 1, wishRevision: 1 };
        tx.create(stageRef, { ...value, migrationId, digest: C.digest(value), firebasePending: true });
        tx.set(ref, { pendingNextSequence: value.arrivalSequence }, { merge: true });
      });
      if (page.docs.length < 50) break; after = page.docs.at(-1);
    }
    await ref.set({ pendingFirebaseComplete: true }, { merge: true });
    return { migrationId, pendingFirebaseComplete: true };
  }
  async function reviewTargets(migrationId, bindings) {
    if (!Array.isArray(bindings)) C.fail(400, 'invalid_request');
    const ref = migrationRef(db, migrationId);
    if (!['importing', 'frozen'].includes((await ref.get()).data()?.phase)) C.fail(409, 'migration_frozen');
    for (const binding of bindings) {
      id(binding.uid);
      const target = await db.doc(`users/${binding.uid}/profiles/account/djAccess/server`).get();
      if (C.targetVersion(target) !== binding.targetBindingRevision) C.fail(409, 'target_binding_changed');
      await ref.collection('targets').doc(binding.uid).set({ targetBindingRevision: binding.targetBindingRevision,
        targetHash: C.targetHash(target.data()), reviewedAt: now() });
    }
    return { migrationId, reviewed: bindings.length };
  }
  async function install(migrationId) {
    const run = (await migrationRef(db, migrationId).get()).data();
    if (run?.phase !== 'frozen') C.fail(409, 'migration_frozen');
    let after;
    for (;;) {
      let q = db.collection('studioImportWishes').where('migrationId', '==', migrationId).orderBy('__name__', 'asc').limit(50);
      if (after) q = q.startAfter(after);
      const page = await q.get();
      for (const record of page.docs) await db.runTransaction(async tx => {
        const stage = (await tx.get(record.ref)).data();
        const current = (await tx.get(wishRef(db, stage.submissionId))).data();
        if (current?.migrationDigest === stage.digest) return;
        const protocol = (await tx.get(db.doc(C.PROTOCOL))).data();
        if (!protocol?.frozen || protocol.migrationId !== migrationId) C.fail(409, 'migration_frozen');
        const owner = (await tx.get(ownerRef(db, stage.submissionId))).data();
        const pendingRef = db.doc('pendingWishes/' + stage.submissionId), pending = await tx.get(pendingRef);
        const blocked = stage.ownerKey ? (await tx.get(db.doc('studioDeletedOwners/' + stage.ownerKey))).exists : false;
        const meta = (await tx.get(db.doc(C.QUEUE))).data() ?? { revision: 0, nextSequence: 0 };
        const active = !stage.erased && !blocked && !C.terminal(stage.state);
        if (active && owner && (C.terminal(owner.state) || owner.failureReason === 'delivery_timeout')) C.fail(409, 'terminal_conflict');
        const updates = active ? await queue.nodes(tx, updateNodes(stage.arrivalSequence)) : [];
        const next = { ...stage, contractVersion: 2, active, provisional: false, migrationDigest: stage.digest,
          sourceUpdatedAt: now(), updatedAt: Timestamp.fromMillis(now()) };
        delete next.migrationId; delete next.digest;
        if (blocked || stage.erased) {
          for (const key of Object.keys(next)) if (!['submissionId', 'contractVersion', 'active', 'provisional', 'migrationDigest', 'sourceUpdatedAt', 'updatedAt'].includes(key)) delete next[key];
          next.state = 'discarded'; next.erased = true;
        }
        tx.set(wishRef(db, stage.submissionId), next);
        if (owner?.uid) tx.set(db.doc(`users/${owner.uid}/wishStatuses/${stage.submissionId}`), {
          state: next.state, wishRevision: next.wishRevision, position: next.position ?? null, text: next.text,
          updatedAt: next.updatedAt, createdAt: owner.createdAt ?? next.updatedAt,
          ...(!active ? { text: null, expiresAt: owner.expiresAt ?? Timestamp.fromMillis(now() + 7 * 86400000) } : {}) });
        if (owner && !blocked) {
          const kept = { ...owner, state: next.state, wishText: active ? next.text : null,
            wishDisplayName: active ? next.displayName ?? null : null };
          delete kept.deliveryDeadlineAt;
          if (active) delete kept.expiresAt; else kept.expiresAt ??= Timestamp.fromMillis(now() + 7 * 86400000);
          tx.set(ownerRef(db, stage.submissionId), kept);
        }
        if (blocked && owner) tx.delete(ownerRef(db, stage.submissionId));
        if (pending.exists) tx.delete(pendingRef);
        if (active && stage.ownerKey && !owner) tx.set(ownerRef(db, stage.submissionId), { uid: null, ownerKey: stage.ownerKey,
          origin: stage.origin, state: stage.state, imported: true, submissionDigest: C.digest({ text: stage.text, displayName: stage.displayName }),
          wishText: stage.text, wishDisplayName: stage.displayName });
        updates.forEach(x => tx.set(x.ref, { count: x.count + 1 }));
        tx.set(db.doc(C.QUEUE), { nextSequence: Math.max(meta.nextSequence ?? 0, stage.arrivalSequence ?? 0) }, { merge: true });
        queue.signal(tx, (meta.revision ?? 0) + 1);
      });
      if (page.docs.length < 50) break; after = page.docs.at(-1);
    }
    return { migrationId, installed: true };
  }
  async function verify(migrationId) {
    const ref = migrationRef(db, migrationId), run = (await ref.get()).data();
    if (run?.phase !== 'frozen') C.fail(409, 'migration_frozen');
    if (!run.pendingFirebaseComplete) C.fail(409, 'incomplete_import');
    const chunks = await ref.collection('chunks').orderBy('chunkIndex', 'asc').get();
    if (!chunks.docs.length || chunks.docs.some((x, i) => x.data().chunkIndex !== i || x.data().state !== 'complete'
        || x.data().finalChunk !== (i === chunks.docs.length - 1))) C.fail(409, 'incomplete_import');
    const sequences = new Set(); let count = 0, active = 0, after;
    for (;;) {
      let q = db.collection('studioImportWishes').where('migrationId', '==', migrationId).orderBy('__name__', 'asc').limit(50);
      if (after) q = q.startAfter(after);
      const page = await q.get();
      for (const doc of page.docs) {
        const stage = doc.data(), actual = (await wishRef(db, stage.submissionId).get()).data();
        if (actual?.migrationDigest !== stage.digest) C.fail(409, 'incomplete_import');
        if (actual.active) { if (sequences.has(actual.arrivalSequence)) C.fail(409, 'sequence_conflict'); sequences.add(actual.arrivalSequence); active++; }
        count++;
      }
      if (page.docs.length < 50) break; after = page.docs.at(-1);
    }
    // Jede bestehende Zugangsversion muss ausdrücklich im geprüften Manifest stehen.
    const live = await db.collection('liveStudioWishes').where('active', '==', true).get();
    if (live.docs.length !== active || live.docs.some(doc => !doc.data().migrationDigest)) C.fail(409, 'incomplete_import');
    const accesses = await db.collectionGroup('djAccess').get();
    for (const access of accesses.docs.filter(x => /^users\/[^/]+\/profiles\/account\/djAccess\/server$/.test(x.ref.path))) {
      const approved = (await ref.collection('targets').doc(access.ref.path.split('/')[1]).get()).data();
      if (approved?.targetBindingRevision !== C.targetVersion(access)) C.fail(409, 'target_not_approved');
    }
    const manifestDigest = C.digest(chunks.docs.map(x => x.data().digest));
    await ref.set({ phase: 'verified', count, active, manifestDigest, targetReviewComplete: true }, { merge: true });
    return { migrationId, verified: true, count, active, manifestDigest };
  }
  async function activate(migrationId) {
    const ref = migrationRef(db, migrationId), protocolEpoch = randomUUID();
    return db.runTransaction(async tx => {
      const run = (await tx.get(ref)).data(), p = (await tx.get(db.doc(C.PROTOCOL))).data();
      if (run?.phase === 'active' && p?.migrationId === migrationId) return { migrationId, protocolEpoch: p.protocolEpoch, active: true };
      if (run?.phase !== 'verified' || !p?.frozen || p.migrationId !== migrationId || !run.targetReviewComplete) C.fail(409, 'incomplete_import');
      tx.set(db.doc(C.PROTOCOL), { contractVersion: 2, authority: 'studio', frozen: false, migrationId, protocolEpoch,
        targetReviewComplete: true, eventSeq: 0 });
      tx.set(db.doc(C.BROADCAST), { state: 'ended', revision: 0, wishboxOpen: false, validUntil: 0 });
      tx.set(db.doc('station/current'), { contractVersion: 2, protocolEpoch, revision: 0, broadcastState: 'unknown',
        onAir: false, wishboxOpen: false, moderatorNick: null, topic: null, updatedAt: Timestamp.fromMillis(0), validUntil: 0 }, { merge: true });
      tx.set(ref, { phase: 'active', activatedAt: now() }, { merge: true });
      return { migrationId, protocolEpoch, active: true };
    });
  }
  return { importChunk, freeze, stagePending, reviewTargets, install, verify, activate };
}
module.exports = { createMigration };
