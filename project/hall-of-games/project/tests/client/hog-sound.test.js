const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../src/client');

function setup(options = {}) {
  const played = [], prefetched = [], freed = [], handlers = {}, events = {}, storage = options.storage || new Map();
  let now = 1000;
  const document = { hidden: false, currentScript: { src: 'https://hog.test/www/app/hog-sound.js?v=shared' } };
  const Client = { pageData: { sound: true, assetRevision: 'r-game', ...options.data } };
  if (!options.browser) {
    Client.playSound = file => played.push(file);
    Client.prefetchSound = file => prefetched.push(file);
    Client.freeSound = file => freed.push(file);
  }
  const window = { Client, URL, Audio: options.Audio || (!options.browser ? function (url) { prefetched.push(url); this.play = () => { played.push(url); }; this.pause = () => freed.push(url); } : undefined),
    HogClientTransport: { listen: (type, work) => { events[type] = work; } }, addEventListener: (type, fn) => { handlers[type] = fn; },
    HogAssetUrl: file => file + '?v=' + Client.pageData.assetRevision,
    sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } };
  const context = { window, document, Client, HogClientTransport: window.HogClientTransport, Date: { now: () => now } };
  for (const file of ['hog-sound-catalog.js', 'hog-sound.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, 'app', file), 'utf8'), context);
  }
  return { sound: window.HogSound, catalog: window.HogSoundCatalog, played, prefetched, freed, handlers, events, document, Client, storage, advance: ms => { now += ms; } };
}

test('zwölf stabile Namen verwenden vorhandene WAV-Dateien und die Kennung der geöffneten Ansicht', () => {
  const env = setup();
  assert.equal(Object.keys(env.catalog).length, 12);
  for (const [name, file] of Object.entries(env.catalog)) {
    assert.equal(env.sound.url(name), 'https://hog.test/www/assets/audio/' + file + '?v=r-game');
    const wav = fs.readFileSync(path.join(root, 'assets/audio', file));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
    assert.ok(wav.length > 44);
  }
  assert.equal(env.sound.play('../anything.wav'), false);
});

test('Stummschaltung, fehlende Einstellungen und verborgene Ansichten bleiben still', () => {
  const env = setup({ data: { sound: false } });
  env.sound.preload(['dice-roll']); assert.equal(env.sound.play('dice-roll'), false);
  assert.equal(env.prefetched.length, 0); assert.equal(env.played.length, 0);
  env.Client.pageData.sound = true; env.document.hidden = true;
  assert.equal(env.sound.play('dice-roll'), false);
  env.document.hidden = false; assert.equal(env.sound.play('dice-roll'), true);
  env.sound.setEnabled(false); env.advance(200);
  assert.equal(env.sound.play('dice-roll'), false);
  const lobby = setup({ data: { sound: undefined, lobby: { settings: { sound: true } } } });
  assert.equal(lobby.sound.enabled(), true);
  lobby.Client.pageData.lobby.settings.sound = false;
  assert.equal(lobby.sound.enabled(), false);
  assert.equal(setup({ data: { sound: undefined } }).sound.enabled(), false);
});

test('Ereignisschlüssel überstehen Wiederöffnen und schnelle Doppelaufrufe erzeugen keinen zweiten Ton', () => {
  const env = setup();
  assert.equal(env.sound.play('game-start', { key: 'dame:123' }), true);
  assert.equal(env.sound.play('game-start'), false);
  env.advance(200);
  assert.equal(env.sound.play('game-start', { key: 'dame:123' }), false);
  const reopened = setup({ storage: env.storage });
  assert.equal(reopened.sound.play('game-start', { key: 'dame:123' }), false);
  assert.equal(reopened.sound.play('game-start', { key: 'dame:456' }), true);
  assert.equal(env.played.length, 1);
});

test('Vorladen und Stoppen verwenden genau dieselbe versionierte Audiodatei', () => {
  const env = setup();
  env.sound.preload(['card-play', 'card-play', 'unknown']); env.sound.play('card-play');
  assert.deepEqual(env.prefetched, [env.played[0]]);
  env.handlers.pagehide(); assert.deepEqual(env.freed, env.prefetched);
  env.sound.release(); assert.equal(env.freed.length, 1);
});

test('fehlende Audio-Unterstützung und abgelehnte Browserwiedergabe blockieren keine Aktion', async () => {
  assert.equal(setup({ browser: true }).sound.play('dice-roll'), false);
  const audios = [], env = setup({ browser: true, Audio: function (url) {
    this.url = url; this.play = () => Promise.reject(new Error('Autoplay blockiert')); this.pause = () => {}; audios.push(this);
  } });
  assert.equal(env.sound.play('dice-roll'), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(audios.length, 1);
  env.handlers.pagehide();
  env.sound.setEnabled(false);
  assert.equal(env.sound.play('action-error'), false);
});

test('der bestätigte Niederlagenton dauert drei Sekunden und klingt in fünf Impulsen aus', () => {
  const wav = fs.readFileSync(path.join(root, 'assets/audio/hog-defeat.wav'));
  let format, data;
  for (let at = 12; at + 8 <= wav.length;) {
    const name = wav.toString('ascii', at, at + 4), size = wav.readUInt32LE(at + 4);
    if (name === 'fmt ') { format = wav.subarray(at + 8, at + 8 + size); }
    if (name === 'data') { data = wav.subarray(at + 8, at + 8 + size); }
    at += 8 + size + size % 2;
  }
  assert.equal(format.readUInt16LE(0), 1);
  assert.equal(format.readUInt16LE(14), 16);
  const channels = format.readUInt16LE(2), rate = format.readUInt32LE(4), frames = data.length / (channels * 2);
  assert.ok(Math.abs(frames / rate - 3) < 0.001);
  const peaks = [];
  for (let pulse = 0; pulse < 5; pulse++) {
    let peak = 0;
    const start = Math.round(pulse * rate * 0.625) * channels * 2;
    for (let at = start; at < Math.min(data.length, start + Math.round(rate * 0.5) * channels * 2); at += 2) { peak = Math.max(peak, Math.abs(data.readInt16LE(at))); }
    peaks.push(peak);
  }
  assert.ok(peaks.every(peak => peak > 0));
  assert.ok(peaks.slice(1).every((peak, index) => peak < peaks[index]));
});

test('eine gespeicherte Abschaltung stoppt laufende Dateien und verhindert verspätetes Wiederanlaufen', async () => {
  let resolve, pauses = 0; const env = setup({ Audio: function () { this.play = () => new Promise(done => { resolve = done; }); this.pause = () => { pauses++; }; } });
  env.sound.play('defeat'); env.events['hog:sound:settings']({ enabled: false });
  assert.equal(pauses, 1); assert.equal(env.Client.pageData.sound, false); assert.equal(env.sound.play('card-play'), false);
  env.events['hog:sound:settings']({ enabled: true }); resolve(); await new Promise(done => setImmediate(done));
  assert.equal(pauses, 2, 'Der vor dem Ausschalten angeforderte Ton bleibt gestoppt.');
  assert.equal(env.sound.play('card-play'), true);
});

test('Ein Aktionston lädt während der Animation dieselbe Datei vor; stumm wird nichts angefordert',()=>{
  const f=setup(),land=f.sound.cue('piece-place');assert.equal(f.prefetched.length,1);assert.equal(f.played.length,0);land();assert.deepEqual(f.prefetched,f.played);
  const silent=setup({data:{sound:false}});silent.sound.cue('piece-place');assert.equal(silent.prefetched.length,0);
});

test('an eine Animation gebundene Töne werden beim Ausschalten dauerhaft verworfen', () => {
  const f = setup(), landing = f.sound.cue('piece-place'); f.sound.setEnabled(false); f.sound.setEnabled(true);
  assert.equal(landing(), false); assert.equal(f.played.length, 0);
  f.sound.setEnabled(false); const silent = f.sound.cue('piece-capture'); f.sound.setEnabled(true); assert.equal(silent(), false);
  const fresh = f.sound.cue('piece-place'); assert.equal(fresh(), true); f.advance(200); assert.equal(fresh(), false); assert.equal(f.played.length, 1);
});
