'use strict';
const { randomUUID } = require('node:crypto');
const C = require('./studio-contract');
const revisionOps = new Set(['acquire', 'confirmConnection', 'suspend', 'setTopic', 'setWishbox', 'end',
  'handoverOffer', 'handoverAccept', 'handoverReady', 'handoverOutro', 'handoverDisconnected',
  'handoverTransfer', 'handoverComplete', 'handoverCancel']);
const resultRef = (db, uid, id) => db.doc('studioBroadcastCommands/' + C.hash(uid + ':' + id));
function createBroadcast({ db, Timestamp, access, now = Date.now }) {
  function projection(tx, s, p, previous) {
    const value = C.publicStation(s, p, previous, now());
    tx.set(db.doc('station/current'), { ...value, updatedAt: Timestamp.fromMillis(value.updatedAt),
      serverTime: Timestamp.fromMillis(now()) });
  }
  const visible = (s, uid) => {
    if (!s) return null;
    const own = s.ownerUid === uid;
    const value = { revision: s.revision, state: s.state !== 'ended' && s.validUntil <= now() ? 'expired' : s.state,
      topic: s.topic, nick: s.nick, wishboxOpen: s.state === 'live' && s.validUntil > now() && s.wishboxOpen,
      lastConfirmedAt: s.lastConfirmedAt, validUntil: s.validUntil,
      ...(own ? { sessionId: s.sessionId, authorityEpoch: s.authorityEpoch, targetBindingRevision: s.targetBindingRevision,
        connectionGeneration: s.connectionGeneration, confirmationSeq: s.confirmationSeq } : {}) };
    if (s.handover && (own || s.handover.toUid === uid || s.handover.fromUid === uid)) {
      const h = s.handover; value.handover = { id: h.id, phase: h.phase, fromUid: h.fromUid, toUid: h.toUid };
    }
    return value;
  };
  async function status(uid, input) {
    if (input.requestIds !== undefined && (!Array.isArray(input.requestIds) || input.requestIds.length > 20
        || input.requestIds.some(id => !C.UUID.test(id)))) C.fail(400, 'invalid_request');
    const s = (await db.doc(C.BROADCAST).get()).data();
    const receipts = await Promise.all((input.requestIds ?? []).map(id => resultRef(db, uid, id).get()));
    return { contractVersion: 2, serverTime: now(), supportsWishboxPreparation: true, revision: s?.revision ?? 0, broadcast: visible(s, uid),
      candidate: s?.handover?.toUid === uid ? s.handover.target ?? null : null,
      commands: receipts.filter(x => x.exists).map(x => ({ requestId: x.data().requestId, result: x.data().result })) };
  }
  async function action(uid, input) {
    C.version(input);
    if (input.operation === 'status') return status(uid, input);
    C.request(input);
    if (!revisionOps.has(input.operation) && !['heartbeat', 'renewReservation'].includes(input.operation)) C.fail(400, 'invalid_request');
    if (['confirmConnection', 'handoverTransfer'].includes(input.operation) && input.wishboxOpen !== undefined
        && typeof input.wishboxOpen !== 'boolean') C.fail(400, 'invalid_request');
    // Belege vor erneuter Autorisierung beantworten; niemand erhält fremde Belege.
    const receipt = await resultRef(db, uid, input.requestId).get();
    const fingerprint = C.digest(input);
    if (receipt.exists) {
      if (receipt.data().digest !== fingerprint) C.fail(409, 'request_conflict');
      return receipt.data().result;
    }
    await access.account(uid);
    if (input.operation === 'handoverOffer') {
      if (typeof input.toUid !== 'string' || !input.toUid || input.toUid.includes('/') || input.toUid === uid) C.fail(400, 'invalid_request');
      await access.account(input.toUid);
    }
    if (input.operation.startsWith('handover') && input.operation !== 'handoverOffer') {
      const state = (await db.doc(C.BROADCAST).get()).data();
      if (state?.handover) await Promise.all([access.account(state.handover.fromUid), access.account(state.handover.toUid)]);
    }
    const newId = randomUUID(), epoch = randomUUID(), eventId = randomUUID();
    return db.runTransaction(async tx => {
      const ref = resultRef(db, uid, input.requestId), saved = await tx.get(ref);
      if (saved.exists) {
        if (saved.data().digest !== fingerprint) C.fail(409, 'request_conflict');
        return saved.data().result;
      }
      const p = (await tx.get(db.doc(C.PROTOCOL))).data();
      if (p?.authority !== 'studio') C.fail(409, 'session_conflict');
      if (p.frozen) C.fail(409, 'migration_frozen');
      const previous = (await tx.get(db.doc('station/current'))).data();
      const current = (await tx.get(db.doc(C.BROADCAST))).data();
      const a = await access.read(uid, tx);
      const target = input.operation === 'handoverOffer' ? await access.read(input.toUid, tx) : null;
      let s = current ? { ...current, ...(current.handover ? { handover: { ...current.handover } } : {}) } : null;
      let generationRef = null;
      if (['confirmConnection', 'handoverReady'].includes(input.operation)) {
        const part = input.operation === 'handoverReady' ? s?.handover?.target : s;
        if (part?.sessionId && part.connectionGeneration !== input.connectionGeneration && C.UUID.test(input.connectionGeneration)) {
          generationRef = db.doc('studioConnectionGenerations/' + C.hash(part.sessionId + ':' + input.connectionGeneration));
          if ((await tx.get(generationRef)).exists) C.fail(409, 'generation_mismatch');
        }
      }
      if (revisionOps.has(input.operation) && (!C.int(input.expectedRevision) || input.expectedRevision !== (s?.revision ?? 0))) C.fail(409, 'revision_conflict');
      let event = null, introAllowed = false;
      if (input.operation.startsWith('handover') && input.operation !== 'handoverOffer' && s?.handover) {
        const from = await access.read(s.handover.fromUid, tx), to = await access.read(s.handover.toUid, tx);
        const source = s.ownerUid === from.uid ? s : null, candidate = s.handover.target ?? (s.ownerUid === to.uid ? s : null);
        if (source && (source.linkRevision !== from.linkRevision || source.targetBindingRevision !== from.targetBindingRevision)
            || candidate && (candidate.linkRevision !== to.linkRevision || candidate.targetBindingRevision !== to.targetBindingRevision)) C.fail(409, 'target_binding_changed');
        if (s.handover.sourceBinding && (s.handover.sourceBinding.linkRevision !== from.linkRevision ||
            s.handover.sourceBinding.targetBindingRevision !== from.targetBindingRevision)) C.fail(409, 'target_binding_changed');
      }
      const bind = (part = s) => {
        if (!part || part.ownerUid !== uid || input.sessionId !== part.sessionId || input.authorityEpoch !== part.authorityEpoch) C.fail(409, 'session_conflict');
        if (part.validUntil <= now() || part.state === 'ended') C.fail(409, 'session_expired');
        if (part.targetBindingRevision !== a.targetBindingRevision || (input.targetBindingRevision !== undefined && input.targetBindingRevision !== a.targetBindingRevision)) C.fail(409, 'target_binding_changed');
        if (part.linkRevision !== a.linkRevision) C.fail(409, 'permission_denied');
      };
      const progress = (part, allowNew) => {
        const changed = part.connectionGeneration !== input.connectionGeneration;
        if (changed && !allowNew) C.fail(409, 'generation_mismatch');
        const e = C.evidence(input, part, changed);
        Object.assign(part, e, { connectionGeneration: input.connectionGeneration,
          lastConfirmedAt: now() - e.progressAgeMs, validUntil: now() - e.progressAgeMs + 45000 });
      };
      switch (input.operation) {
        case 'renewReservation': {
          const own = s?.handover?.toUid === uid && s.handover.target ? s.handover.target : s;
          bind(own);
          if (own.state !== 'reserved' || own.started === true || own.connectionGeneration) C.fail(409, 'session_conflict');
          own.validUntil = now() + 45000; break;
        }
        case 'acquire':
          if (s && s.state !== 'ended' && s.validUntil > now()) C.fail(409, 'session_conflict');
          s = { ...a, ownerUid: uid, sessionId: newId, authorityEpoch: epoch, revision: (s?.revision ?? 0),
            state: 'reserved', topic: '', wishboxOpen: false, validUntil: now() + 45000, lastConfirmedAt: 0,
            confirmationSeq: 0, connectionGeneration: null };
          break;
        case 'confirmConnection': {
          bind();
          if (s.state === 'interrupted' && s.connectionGeneration === input.connectionGeneration) C.fail(409, 'generation_mismatch');
          progress(s, true);
          const started = s.started === true; s.state = 'live'; s.started = true;
          if (!started) { s.wishboxOpen = input.wishboxOpen !== false; event = { type: 'start', previousModeratorNick: null }; }
          break;
        }
        case 'suspend':
          if (s?.handover?.toUid === uid && s.handover.target) {
            bind(s.handover.target); if (s.handover.target.connectionGeneration !== input.connectionGeneration) C.fail(409, 'generation_mismatch');
            s.handover.target.state = 'interrupted';
          } else {
            bind(); if (s.connectionGeneration !== input.connectionGeneration) C.fail(409, 'generation_mismatch'); s.state = 'interrupted';
          }
          break;
        case 'heartbeat':
          if (s?.handover?.toUid === uid && s.handover.target) {
            bind(s.handover.target); if (s.handover.target.state !== 'live') C.fail(409, 'session_conflict'); progress(s.handover.target, false);
          } else { bind(); if (s.state !== 'live') C.fail(409, 'session_conflict'); progress(s, false); }
          break;
        case 'setTopic': {
          const own = s?.handover?.toUid === uid && s.handover.target ? s.handover.target : s;
          bind(own); if (!C.text(input.topic, 80, true)) C.fail(400, 'invalid_request'); own.topic = input.topic; break;
        }
        case 'setWishbox': bind(); if (typeof input.open !== 'boolean' || s.state !== 'live') C.fail(400, 'invalid_request'); s.wishboxOpen = input.open; break;
        case 'end': bind(); s.state = 'ended'; s.wishboxOpen = false; s.validUntil = now();
          if (s.started === true) event = { type: 'end', previousModeratorNick: null }; delete s.handover; break;
        case 'handoverOffer':
          bind(); if (s.state !== 'live' || s.handover && !['complete', 'cancelled'].includes(s.handover.phase)) C.fail(409, 'handover_conflict');
          s.handover = { id: newId, phase: 'offered', fromUid: uid, toUid: input.toUid, toNick: target.nick,
            sourceBinding: { linkRevision: s.linkRevision, targetBindingRevision: s.targetBindingRevision } }; break;
        case 'handoverAccept':
          if (s?.handover?.id !== input.handoverId || s.handover.phase !== 'offered' || s.handover.toUid !== uid
              || s.validUntil <= now()) C.fail(409, 'handover_conflict');
          if (!C.text(input.topic, 80, true)) C.fail(400, 'invalid_request');
          s.handover.phase = 'accepted'; s.handover.target = { ...a, ownerUid: uid, sessionId: newId, authorityEpoch: epoch,
            topic: input.topic, state: 'reserved', validUntil: now() + 45000, confirmationSeq: 0 }; break;
        default: {
          const h = s?.handover;
          if (!h || h.id !== input.handoverId) C.fail(409, 'handover_conflict');
          if (input.operation === 'handoverReady') {
            bind(h.target); if (!['accepted', 'ready'].includes(h.phase)) C.fail(409, 'handover_conflict');
            if (h.target.state === 'interrupted' && h.target.connectionGeneration === input.connectionGeneration) C.fail(409, 'generation_mismatch');
            progress(h.target, true); h.target.state = 'live'; h.phase = 'ready';
          } else if (input.operation === 'handoverOutro') {
            bind(); if (h.phase !== 'ready' || h.target.state !== 'live' || h.target.validUntil <= now()) C.fail(409, 'handover_conflict'); h.phase = 'outro';
          } else if (input.operation === 'handoverDisconnected') {
            bind(); if (h.phase !== 'outro') C.fail(409, 'handover_conflict'); h.phase = 'disconnected';
          } else if (input.operation === 'handoverTransfer') {
            bind(h.target); if (h.phase !== 'disconnected' || h.target.state !== 'live' || s.validUntil <= now()) C.fail(409, 'handover_conflict');
            progress(h.target, false);
            event = { type: 'handover', previousModeratorNick: s.nick };
            s = { ...h.target, revision: s.revision, state: 'live', started: true, topic: h.target.topic, wishboxOpen: input.wishboxOpen !== false,
              handover: { ...h, phase: 'transferred' } }; delete s.handover.target; introAllowed = true;
          } else if (input.operation === 'handoverComplete') {
            bind(); if (h.phase !== 'transferred') C.fail(409, 'handover_conflict'); h.phase = 'complete';
          } else if (input.operation === 'handoverCancel') {
            if (!['offered', 'accepted', 'ready', 'outro', 'disconnected'].includes(h.phase)) C.fail(409, 'handover_conflict');
            if (!(uid === h.toUid && h.phase === 'offered' && !h.target)) bind(uid === h.toUid ? h.target : s);
            h.phase = 'cancelled'; delete h.target;
          }
        }
      }
      if (!['heartbeat', 'renewReservation'].includes(input.operation)) s.revision++;
      // Fremde Ziel-Sitzungsdaten bleiben ausschließlich beim jeweiligen Beteiligten.
      const result = { contractVersion: 2, serverTime: now(), requestId: input.requestId, applied: true,
        broadcast: visible(s, uid), candidate: s?.handover?.toUid === uid ? s.handover.target ?? null : null,
        ...(introAllowed ? { introAllowed: true } : {}) };
      if (event) {
        const eventSeq = (p.eventSeq ?? 0) + 1;
        tx.create(db.doc('studioBroadcastEvents/' + String(eventSeq).padStart(16, '0')), {
          ...event, eventId, eventSeq, createdAt: now(), moderatorNick: s.nick, topic: s.topic });
        tx.set(db.doc(C.PROTOCOL), { eventSeq }, { merge: true });
      }
      if (generationRef) tx.create(generationRef, { used: true });
      tx.set(db.doc(C.BROADCAST), s); projection(tx, s, p, previous);
      tx.create(ref, { uid, requestId: input.requestId, digest: fingerprint, result, createdAt: now(),
        deleteAfter: Timestamp.fromMillis(now() + 7 * 86400000) });
      return result;
    });
  }
  return { action };
}
module.exports = { createBroadcast };
