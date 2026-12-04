const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEditorialDrafts } = require('../../../editorial-drafts');

function fixture() {
  const docs = new Map(), rights = new Map([['writer', 'submit'], ['reviewer', 'review']]);
  let queue = Promise.resolve();
  const db = { doc: path => ({ path }), runTransaction: action => {
    const run = queue.then(async () => {
      const writes = [];
      const tx = { get: async ref => ({ exists: docs.has(ref.path), data: () => docs.get(ref.path) }),
        create: (ref, value) => writes.push([ref.path, value]),
        update: (ref, value) => writes.push([ref.path, { ...docs.get(ref.path), ...value }]) };
      const result = await action(tx);
      for (const [path, value] of writes) docs.set(path, value);
      return result;
    });
    queue = run.catch(() => {}); return run;
  } };
  class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const adapters = { page: {
    validate: payload => {
      if (!payload || typeof payload.text !== 'string' || !Number.isInteger(payload.revision)) throw new HttpsError('invalid-argument', 'Ungültig');
      return { text: payload.text, revision: payload.revision };
    },
    authorizeSubmit: async uid => { if (rights.get(uid) !== 'submit') throw new HttpsError('permission-denied', 'Nicht berechtigt'); },
    authorizeReview: async uid => { if (rights.get(uid) !== 'review') throw new HttpsError('permission-denied', 'Nicht berechtigt'); },
    apply: async (payload, author, tx) => {
      const ref = db.doc('pages/start'), snapshot = await tx.get(ref);
      if ((snapshot.data()?.revision || 0) !== payload.revision) throw new HttpsError('aborted', 'Inhalt geändert');
      tx.update(ref, { text: payload.text, revision: payload.revision + 1, author });
    },
  } };
  const api = createEditorialDrafts({ db, Timestamp: { now: () => 123 }, HttpsError, adapters });
  const request = (uid, data) => ({ auth: { uid, token: { email_verified: true } }, data });
  return { api, docs, rights, request };
}

test('Ein Entwurf bleibt privat und wird erst bei berechtigter Freigabe atomar angewandt', async () => {
  const f = fixture(), id = 'draft_1234567890123456';
  f.docs.set('pages/start', { text: 'Alt', revision: 1 });
  const input = { id, kind: 'page', payload: { text: 'Neu', revision: 1 } };
  assert.equal((await f.api.submit(f.request('writer', input))).state, 'pending');
  assert.equal(f.docs.get('pages/start').text, 'Alt');
  assert.equal((await f.api.submit(f.request('writer', input))).replayed, true);
  await assert.rejects(f.api.decide(f.request('writer', { id, decision: 'approve' })), { code: 'permission-denied' });
  assert.equal((await f.api.decide(f.request('reviewer', { id, decision: 'approve' }))).state, 'approved');
  assert.equal(f.docs.get('pages/start').text, 'Neu');
  assert.equal((await f.api.decide(f.request('reviewer', { id, decision: 'approve' }))).replayed, true);
});

test('Veraltete oder abgelehnte Entwürfe ändern den veröffentlichten Inhalt nicht', async () => {
  const f = fixture(), id = 'draft_1234567890123456';
  f.docs.set('pages/start', { text: 'Alt', revision: 2 });
  await f.api.submit(f.request('writer', { id, kind: 'page', payload: { text: 'Neu', revision: 1 } }));
  await assert.rejects(f.api.decide(f.request('reviewer', { id, decision: 'approve' })), { code: 'aborted' });
  assert.equal(f.docs.get('editorialDrafts/' + id).state, 'pending');
  assert.equal((await f.api.decide(f.request('reviewer', { id, decision: 'reject' }))).state, 'rejected');
  await assert.rejects(f.api.decide(f.request('reviewer', { id, decision: 'approve' })), { code: 'failed-precondition' });
  assert.equal(f.docs.get('pages/start').text, 'Alt');
});

test('Kennungswiederverwendung und zwischenzeitlich entzogene Freigaben werden abgewiesen', async () => {
  const f = fixture(), id = 'draft_1234567890123456';
  const input = { id, kind: 'page', payload: { text: 'Neu', revision: 0 } };
  await f.api.submit(f.request('writer', input));
  await assert.rejects(f.api.submit(f.request('writer', { ...input, payload: { ...input.payload, text: 'Anders' } })), { code: 'already-exists' });
  f.rights.delete('reviewer');
  await assert.rejects(f.api.decide(f.request('reviewer', { id, decision: 'approve' })), { code: 'permission-denied' });
  assert.equal(f.docs.get('editorialDrafts/' + id).state, 'pending');
});

test('Unbekannte Bereiche und zu große Entwürfe schreiben keine Daten', async () => {
  const f=fixture(), id='draft_1234567890123456';
  await assert.rejects(f.api.submit(f.request('writer',{id,kind:'__proto__',payload:{}})),{code:'invalid-argument'});
  await assert.rejects(f.api.submit(f.request('writer',{id,kind:'page',payload:{text:'ü'.repeat(500000),revision:0}})),{code:'resource-exhausted'});
  assert.equal(f.docs.size,0);
});
