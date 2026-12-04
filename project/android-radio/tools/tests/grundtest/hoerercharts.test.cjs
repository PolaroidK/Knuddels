// Stufe 2: Grundtest der Homepage-Hörercharts im lokalen Vorschaudienst. Zwei Browser stimmen ab,
// der Dienst startet neu und liefert dieselben Stimmen und Einstellungen aus der dauerhaften Ablage.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { temporaryFile, serverFor } = require('../hilfen/charts-server.cjs');

test('Getrennte Browser, parallele Stimmen und Serverneustart verwenden denselben dauerhaften lokalen Stand', async t => {
  const file = await temporaryFile(t), api = await serverFor(t, { file });
  const a = await api('recent'), b = await api('recent');
  assert.equal(a.data.songs.length, 10);
  assert.equal((await api('settings')).data.visible, true);
  assert.equal((await api('visibility', { visible: false })).data.saved, true);
  assert.equal((await api('visibility', { visible: 'false' })).status, 400);
  assert.notEqual(a.cookie, b.cookie);
  const songId = a.data.songs[0].id;
  const payload = stars => ({ commandId: randomUUID(), month: '2026-11', songId, stars });
  const results = await Promise.all([api('vote', payload(5), a.cookie), api('vote', payload(3), b.cookie)]);
  assert.deepEqual(results.map(result => result.status), [200, 200]);
  assert.equal((await api('report?month=2026-11', null, a.cookie)).data.rows[0].average, 4);
  const restarted = await serverFor(t, { file });
  assert.equal((await restarted('settings')).data.visible, false);
  assert.equal((await restarted('recent', null, a.cookie)).data.songs[0].stars, 5);
  assert.equal((await restarted('report?month=2026-11')).data.totalVotes, 2);
});
