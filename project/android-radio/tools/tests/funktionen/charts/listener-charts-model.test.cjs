const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const model = require('../../../listener-charts-model.cjs');
const november = Date.parse('2026-11-10T12:00:00Z');
const voter = name => createHash('sha256').update(name).digest('hex');
const song = (title, artist = 'Beispielband') => { const value = { title, artist }; return { ...value, id: model.songKey(value) }; };
function vote(state, item, stars, owner = 'browser-a', now = november, commandId = randomUUID()) {
  const request = { voter: voter(owner), commandId, month: model.monthKey(now), songId: item.id, stars };
  return { request, result: model.castVote(state, request, [item], now) };
}
test('Jeder Browser darf alle zehn Songs unabhängig bewerten; Änderungen zählen nicht doppelt', () => {
  const state = model.initialState(), songs = Array.from({ length: 10 }, (_, i) => song(`Titel ${i}`));
  for (const item of songs) vote(state, item, 5);
  assert.equal(model.report(state, '2026-11', november).totalVotes, 10);
  vote(state, songs[0], 1);
  vote(state, songs[0], 3, 'browser-b');
  const result = model.report(state, '2026-11', november);
  assert.equal(result.totalVotes, 11);
  const row = result.rows.find(row => row.id === songs[0].id);
  assert.equal(row.votes, 2); assert.equal(row.average, 2); assert.deepEqual(row.counts, [1, 0, 1, 0, 0]);
});
test('Eine alte idempotente Wiederholung setzt eine neuere Bewertung nicht zurück', () => {
  const state = model.initialState(), item = song('Abendlicht');
  const first = vote(state, item, 1);
  vote(state, item, 5);
  assert.equal(model.castVote(state, first.request, [], november).replayed, true);
  assert.equal(model.report(state, '2026-11', november).rows[0].average, 5);
  assert.throws(() => model.castVote(state, { ...first.request, stars: 2 }, [item], november));
  assert.throws(() => model.castVote(state, { ...first.request, voter: voter('fremd') }, [item], november));
});

test('Gemeinsamer Vorschauvertrag entfernt nur die eigene Stimme und behält Rücknahmebelege', () => {
  const state=model.initialState(),item=song('Abendlicht');
  vote(state,item,5);vote(state,item,2,'browser-b');
  const removal=vote(state,item,0);
  assert.equal(model.report(state,'2026-11',november).rows[0].average,2);
  vote(state,item,0,'browser-b');
  assert.deepEqual(model.report(state,'2026-11',november).rows,[]);
  vote(state,item,4);assert.equal(model.castVote(state,removal.request,[],november).replayed,true);
  assert.equal(model.report(state,'2026-11',november).totalVotes,1);
  assert.equal(model.report(state,'2026-11',november).rows[0].average,4);
  model.validateState(state);
});
test('Songidentität erhält Versionen und vereinheitlicht nur Schreibweise und Leerraum', () => {
  assert.equal(song('  Abendlicht ', 'BEISPIELBAND').id, song('Abendlicht').id);
  assert.notEqual(song('Abendlicht - Live').id, song('Abendlicht').id);
  assert.notEqual(song('Abendlicht', 'Andere Band').id, song('Abendlicht').id);
});
test('Monatsgrenze folgt Berlin sowohl in Sommerzeit als auch Winterzeit', () => {
  assert.equal(model.monthKey(Date.parse('2026-10-31T22:59:59Z')), '2026-10');
  assert.equal(model.monthKey(Date.parse('2026-10-31T23:00:00Z')), '2026-11');
  assert.equal(model.monthKey(Date.parse('2026-06-30T21:59:59Z')), '2026-06');
  assert.equal(model.monthKey(Date.parse('2026-06-30T22:00:00Z')), '2026-07');
});
test('Monatsabschluss archiviert genau einmal; derselbe Song beginnt im neuen Monat ohne alte Stimme', () => {
  const state = model.initialState(), item = song('Abendlicht'), october = Date.parse('2026-10-31T22:59:00Z');
  vote(state, item, 5, 'browser-a', october);
  assert.equal(model.closeMonths(state, november), true);
  const archive = JSON.stringify(state.months['2026-10']);
  assert.equal(model.closeMonths(state, november + 1000), false);
  vote(state, item, 1);
  assert.equal(JSON.stringify(state.months['2026-10']), archive);
  assert.equal(model.report(state, '2026-10', november).rows[0].average, 5);
  assert.equal(model.report(state, '2026-11', november).rows[0].average, 1);
  const request = { voter: voter('browser-a'), commandId: randomUUID(), month: '2026-10', songId: item.id, stars: 3 };
  assert.throws(() => model.castVote(state, request, [item], november));
  model.validateState(state);
});
test('Unbekannte Songs, ungültige Sterne und manipulierte Monatsarchive werden verworfen', () => {
  const item = song('Abendlicht');
  for (const stars of [-1, 6, 2.5, '5', null]) assert.throws(() => vote(model.initialState(), item, stars));
  const state = model.initialState(), { request } = vote(state, item, 5);
  assert.throws(() => model.castVote(state, { ...request, commandId: randomUUID() }, [], november));
  assert.throws(() => model.report(state, '2026-13', november));
  assert.throws(() => model.report(state, '2026-12', november));
  model.closeMonths(state, Date.parse('2026-12-01T12:00:00Z'));
  state.months['2026-11'].results[0].average = 100;
  assert.throws(() => model.validateState(state));
});
