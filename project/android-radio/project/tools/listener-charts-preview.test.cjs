const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { randomUUID, createHash } = require('node:crypto');
const { createChartsService } = require('./listener-charts-preview.cjs');
const model = require('./listener-charts-model.cjs');
const { recyclePath } = require('./recycle-path.cjs');
const work = path.resolve(__dirname, '../../../../build/android-radio/listener-charts-tests');
const fixedNow = Date.parse('2026-11-10T12:00:00Z');
const history = () => Array.from({ length: 12 }, (_, i) => ({ timestamp: fixedNow / 1000 - 60 * (i + 1), metadata: { song: `Beispielband - Titel ${i}` } }));
async function temporaryFile(t) {
  await fs.mkdir(work, { recursive: true });
  const file = path.join(work, `${randomUUID()}.json`);
  t.after(() => recyclePath(file));
  return file;
}
async function serverFor(t, options) {
  const service = await createChartsService({ now: () => fixedNow, loadHistory: history, startTimer: false, ...options });
  const server = http.createServer((request, response) => service.handle(request, response));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { service.stop(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const url = `http://127.0.0.1:${server.address().port}/preview/listener-charts/`;
  return (route, data, cookie, extraHeaders = {}) => new Promise((resolve, reject) => {
    const body = data ? JSON.stringify(data) : null;
    const request = http.request(url + route, { method: data ? 'POST' : 'GET', headers: {
      host: '127.0.0.1:18765', ...(cookie ? { cookie } : {}), ...(data ? { 'content-type': 'application/json' } : {}), ...extraHeaders,
      ...(body ? { 'content-length': Buffer.byteLength(body) } : {}),
    } }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => {
        try { resolve({ status: response.statusCode, cookie: response.headers['set-cookie']?.[0]?.split(';')[0], data: JSON.parse(Buffer.concat(chunks).toString('utf8')) }); }
        catch (error) { reject(error); }
      });
    });
    request.on('error', reject); request.end(body);
  });
}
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
test('Unzulässige Herkunft und zusätzliche Nutzdaten erzeugen keine Stimmen', async t => {
  const file = await temporaryFile(t), api = await serverFor(t, { file });
  const initial = await api('recent');
  const payload = { commandId: randomUUID(), month: '2026-11', songId: initial.data.songs[0].id, stars: 5 };
  assert.equal((await api('vote', payload, initial.cookie, { origin: 'https://fremd.invalid' })).status, 403);
  assert.equal((await api('vote', { ...payload, voter: 'fremder-browser' }, initial.cookie)).status, 400);
  assert.equal((await api('vote', payload, initial.cookie, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await api('report?month=2026-11')).data.totalVotes, 0);
});
test('Ein fehlgeschlagener Dateischreibvorgang meldet keinen Erfolg und verändert die eigene Bewertung nicht', async t => {
  const file = await temporaryFile(t);
  const api = await serverFor(t, { file, write: async () => { throw new Error('disk unavailable'); } });
  const initial = await api('recent');
  const result = await api('vote', { commandId: randomUUID(), month: '2026-11', songId: initial.data.songs[0].id, stars: 5 }, initial.cookie);
  assert.equal(result.status, 503);
  assert.equal((await api('recent', null, initial.cookie)).data.songs[0].stars, 0);
});
test('Beschädigte Speicherung wird weder still ersetzt noch als leere erfolgreiche Auswertung behandelt', async t => {
  const file = await temporaryFile(t);
  await fs.writeFile(file, '{kaputt');
  const api = await serverFor(t, { file });
  assert.equal((await api('months')).status, 503);
  assert.equal(await fs.readFile(file, 'utf8'), '{kaputt');
});
test('Der laufende Server schließt Monate auch ohne Seitenaufruf ab und ein Neustart holt Abschlüsse nach', { timeout: 40000 }, async t => {
  const file = await temporaryFile(t);
  let now = Date.parse('2026-10-31T22:59:59Z');
  const state = model.initialState(), song = { artist: 'Beispielband', title: 'Abendlicht' };
  song.id = model.songKey(song);
  model.castVote(state, { voter: createHash('sha256').update('test').digest('hex'), commandId: randomUUID(), month: '2026-10', songId: song.id, stars: 5 }, [song], now);
  await fs.writeFile(file, JSON.stringify(state));
  const service = await createChartsService({ file, now: () => now });
  t.after(() => service.stop());
  now = Date.parse('2026-10-31T23:00:00Z');
  await new Promise(resolve => setTimeout(resolve, 30500));
  const saved = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(saved.months['2026-10'].status, 'closed');
  assert.equal(saved.months['2026-10'].results[0].average, 5);
  const second = await temporaryFile(t);
  await fs.writeFile(second, JSON.stringify(state));
  const restart = await createChartsService({ file: second, now: () => now, startTimer: false });
  restart.stop();
  assert.equal(JSON.parse(await fs.readFile(second, 'utf8')).months['2026-10'].status, 'closed');
});
