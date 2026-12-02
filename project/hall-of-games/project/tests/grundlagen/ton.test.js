// Stufe 1: gemeinsame Tonbausteine (hog-sound, hog-game-sounds, hog-defeat, hog-victory-sound) genau einmal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createClock } = require('../../../../tools/testing/clock.cjs');
const { parsePage } = require('../hilfen/client-dom');

const app = path.resolve(__dirname, '../../src/client/app');
const run = (file, context) => vm.runInNewContext(fs.readFileSync(path.join(app, file), 'utf8'), context, { filename: file });

// Tonbaustein mit Plattform-Wiedergabe (Client.playSound) oder Browser-Audio.
function sound(options = {}) {
  const played = [], prefetched = [], freed = [], handlers = {}, events = {}, storage = options.storage || new Map();
  let now = 1000;
  const document = { hidden: false, currentScript: { src: 'https://hog.test/www/app/hog-sound.js?v=shared' } };
  const Client = { pageData: { sound: true, assetRevision: 'r-game', ...options.data },
    playSound: file => played.push(file), prefetchSound: file => prefetched.push(file), freeSound: file => freed.push(file) };
  if (options.Audio) { delete Client.playSound; delete Client.prefetchSound; delete Client.freeSound; }
  const Audio = options.Audio || function (url) { prefetched.push(url); this.play = () => { played.push(url); }; this.pause = () => freed.push(url); };
  const window = { Client, URL, Audio, addEventListener: (type, fn) => { handlers[type] = fn; },
    HogClientTransport: { listen: (type, work) => { events[type] = work; } },
    HogAssetUrl: file => file + '?v=' + Client.pageData.assetRevision,
    sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } };
  const context = { window, document, Client, HogClientTransport: window.HogClientTransport, Date: { now: () => now } };
  ['hog-sound-catalog.js', 'hog-sound.js'].forEach(file => run(file, context));
  return { sound: window.HogSound, catalog: window.HogSoundCatalog, played, prefetched, freed, handlers, events, document, Client, storage, advance: ms => { now += ms; } };
}

test('der Tonkatalog nennt vorhandene WAV-Dateien und versioniert sie mit der Kennung der Ansicht', () => {
  const env = sound();
  assert.equal(Object.keys(env.catalog).length, 12);
  for (const [name, file] of Object.entries(env.catalog)) {
    assert.equal(env.sound.url(name), 'https://hog.test/www/assets/audio/' + file + '?v=r-game');
    const wav = fs.readFileSync(path.resolve(app, '../assets/audio', file));
    assert.equal(wav.toString('ascii', 0, 4) + wav.toString('ascii', 8, 12), 'RIFFWAVE');
  }
  assert.equal(env.sound.play('../anything.wav'), false);
});

test('Stummschaltung, fehlende Einstellung und verborgene Ansicht bleiben still', () => {
  const env = sound({ data: { sound: false } });
  env.sound.preload(['dice-roll']); assert.equal(env.sound.play('dice-roll'), false);
  assert.deepEqual([env.prefetched.length, env.played.length], [0, 0]);
  env.Client.pageData.sound = true; env.document.hidden = true; assert.equal(env.sound.play('dice-roll'), false);
  env.document.hidden = false; assert.equal(env.sound.play('dice-roll'), true);
  env.sound.setEnabled(false); env.advance(200); assert.equal(env.sound.play('dice-roll'), false);
  const lobby = sound({ data: { sound: undefined, lobby: { settings: { sound: true } } } });
  assert.equal(lobby.sound.enabled(), true);
  lobby.Client.pageData.lobby.settings.sound = false; assert.equal(lobby.sound.enabled(), false);
  assert.equal(sound({ data: { sound: undefined } }).sound.enabled(), false);
});

test('ein Ereignis erklingt auch nach Wiederöffnen und bei schnellen Doppelaufrufen nur einmal', () => {
  const env = sound();
  assert.equal(env.sound.play('game-start', { key: 'dame:123' }), true);
  assert.equal(env.sound.play('game-start'), false);
  env.advance(200); assert.equal(env.sound.play('game-start', { key: 'dame:123' }), false);
  const reopened = sound({ storage: env.storage });
  assert.equal(reopened.sound.play('game-start', { key: 'dame:123' }), false);
  assert.equal(reopened.sound.play('game-start', { key: 'dame:456' }), true);
  assert.equal(env.played.length, 1);
});

test('eine gespeicherte Abschaltung stoppt laufende Töne und verhindert verspätetes Wiederanlaufen', async () => {
  let resolve, pauses = 0;
  const env = sound({ Audio: function () { this.play = () => new Promise(done => { resolve = done; }); this.pause = () => { pauses++; }; } });
  env.sound.play('defeat'); env.events['hog:sound:settings']({ enabled: false });
  assert.equal(pauses, 1); assert.equal(env.Client.pageData.sound, false); assert.equal(env.sound.play('card-play'), false);
  env.events['hog:sound:settings']({ enabled: true }); resolve(); await new Promise(done => setImmediate(done));
  assert.equal(pauses, 2, 'Der vor dem Ausschalten angeforderte Ton bleibt gestoppt.');
  const landing = env.sound.cue('piece-place'); env.sound.setEnabled(false); env.sound.setEnabled(true);
  assert.equal(landing(), false, 'An eine Animation gebundene Töne werden beim Ausschalten verworfen.');
});

// Spieltöne (Start, Zug, Zeitwarnung, Abschluss) mit steuerbarer Uhr.
function gameSounds() {
  const clock = createClock({ now: 1000 }), handlers = {}, played = [], wins = [];
  let enabledListener, generation = 0, enabled = true;
  const document = { hidden: false, body: { getAttribute: () => 'dame' }, addEventListener: (type, fn) => { handlers[type] = fn; } };
  const window = { HogVictorySound: { play(options) { if (options.sound) wins.push(options); return null; } },
    HogSound: { enabled: () => enabled, generation: () => generation, preload() {}, onEnabledChange(fn) { enabledListener = fn; return () => {}; },
      play: name => played.push({ name, at: clock.now() }) },
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, addEventListener: (type, fn) => { handlers[type] = fn; } };
  run('hog-game-sounds.js', { window, document, Date: clock.Date });
  const names = name => played.filter(entry => entry.name === name).length;
  return { audio: window.HogGameSounds.create(), played, wins, handlers, document, clock, names,
    mute: () => { enabled = false; generation++; enabledListener(false); }, unmute: () => { enabled = true; enabledListener(true); } };
}
const active = extra => ({ id: 'd-123', active: true, myTurn: false, deadline: 16000, ...extra });

test('Start, Zugübergabe und Zeitwarnung folgen sichtbaren Zustandswechseln genau einmal', () => {
  const env = gameSounds(), { audio } = env;
  audio.update(active({ deadline: 0 })); audio.update(active({ deadline: 0 }));
  audio.update(active({ myTurn: true, deadline: 0 })); audio.update(active({ myTurn: true, deadline: 0 }));
  assert.deepEqual(env.played.map(entry => entry.name), ['game-start', 'turn-notification']);
  audio.update(active()); audio.update(active({ myTurn: true }));
  env.clock.advance(9999); assert.equal(env.names('time-warning'), 0);
  env.clock.advance(1); assert.equal(env.names('time-warning'), 1); assert.equal(env.played.at(-1).at, 11000);
  audio.update(active({ myTurn: true, restored: true })); env.clock.advance(6000);
  assert.equal(env.names('time-warning'), 1); assert.equal(env.clock.pending(), 0);
});

test('Animation, Gegnerzug, Ende, Verlassen und Hintergrund verwerfen ausstehende Zeitwarnungen', () => {
  for (const change of [audio => audio.pause(), audio => audio.update(active()), audio => audio.update(active({ active: false })),
    (audio, env) => env.handlers.pagehide(), (audio, env) => { env.document.hidden = true; env.handlers.visibilitychange(); }]) {
    const env = gameSounds(); env.audio.update(active({ myTurn: true }));
    change(env.audio, env); env.clock.advance(20000);
    assert.equal(env.names('time-warning'), 0);
  }
});

test('Niederlage und Sieg erklingen einmal nach dem sichtbaren Ende, nie bei Wiederherstellung oder Stummschaltung', () => {
  const env = gameSounds(), { audio } = env;
  audio.update(active());
  audio.update(active({ active: false, outcome: 'lost' })); audio.update(active({ active: false, outcome: 'lost' }));
  for (const outcome of ['won', 'draw', 'abandoned', undefined]) audio.update(active({ id: 'x-' + outcome, active: false, outcome }));
  audio.update(active({ id: 'restored', active: false, outcome: 'lost', restored: true }));
  assert.equal(env.names('defeat'), 1); assert.equal(env.wins.length, 1);
  audio.update(active({ id: 'restore-win', active: false, outcome: 'won', restored: true }));
  env.mute(); audio.update(active({ id: 'muted', active: false, outcome: 'won' })); env.unmute(); audio.update(active({ id: 'muted', active: false, outcome: 'won' }));
  assert.equal(env.wins.length, 1);
});

// Niederlagenton für Spiele mit eigener Ergebnislogik (hog-defeat).
function defeat() {
  const played = [], stored = new Map(), document = parsePage('<body data-game-id="test"></body>');
  const context = { document, URL, sessionStorage: { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) },
    Audio: function (url) { this.play = () => { if (url.includes('hog-defeat.wav')) played.push(url); }; this.pause = () => {}; },
    Client: { pageData: { sound: true }, playSound: url => played.push(url), prefetchSound() {}, freeSound() {} } };
  context.window = context; document.currentScript = { src: 'https://hog.test/app/hog-sound.js' };
  ['hog-sound-catalog.js', 'hog-sound.js', 'hog-defeat.js'].forEach(file => run(file, context));
  return { played, context, audio: context.HogDefeat };
}
const finished = extra => ({ id: 'partie-1', phase: 'finished', winner: 'opponent', ...extra });

test('der Niederlagenton erklingt nur bei bestätigter persönlicher Niederlage und genau einmal', () => {
  const f = defeat(); f.audio.forWinner(finished()); f.audio.forWinner(finished());
  assert.equal(f.played.length, 1); assert.match(f.played[0], /\/assets\/audio\/hog-defeat\.wav$/);
  for (const extra of [{ winner: 'you' }, { winner: 'draw' }, { winner: null }, { phase: 'active' }, { abandoned: true }, { resigned: true }, { restore: true }, { id: '' }]) {
    const silent = defeat(); silent.audio.forWinner(finished(extra)); assert.equal(silent.played.length, 0, JSON.stringify(extra));
  }
  const muted = defeat(); muted.context.HogSound.setEnabled(false); muted.audio.forWinner(finished());
  muted.context.HogSound.setEnabled(true); muted.context.document.hidden = true; muted.audio.forWinner(finished());
  assert.equal(muted.played.length, 0);
  const special = defeat(); special.audio.play(finished(), false); special.audio.play(finished({ restore: true }), true); special.audio.play(finished(), true);
  assert.equal(special.played.length, 1);
});

test('Ranglistenspiele werten die eigene Platzierung, nicht Reihenfolge, Gleichstand oder Ausstieg', () => {
  for (const [ranking, extra, expected] of [
    [[{ id: 'a', total: 10 }, { id: 'b', total: 20 }, { id: 'c', total: 100, resigned: true }], {}, 1],
    [[{ id: 'a', total: 20 }, { id: 'b', total: 20 }], {}, 0],
    [[{ id: 'b', total: 20 }], {}, 0],
    [[{ id: 'a', total: 10, resigned: true }, { id: 'b', total: 20 }], {}, 0],
    [[{ id: 'a', total: NaN }, { id: 'b', total: 20 }], {}, 0],
    [[{ id: 'a', total: 10 }, { id: 'b', total: 20 }], { personalExit: true }, 0],
  ]) {
    const f = defeat(); f.audio.forLeader(finished({ player: { id: 'a' }, ranking, ...extra }));
    assert.equal(f.played.length, expected, JSON.stringify({ ranking, extra }));
  }
});

test('der Siegklang stoppt beim Ausschalten und ignoriert veraltete Startdaten', () => {
  let receive, opened = 0, closed = 0;
  const value = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  function AudioContext() { opened++; this.currentTime = 0; this.destination = {}; this.close = () => { closed++; return Promise.resolve(); };
    this.createOscillator = () => ({ frequency: value, connect() {}, start() {}, stop() {} }); this.createGain = () => ({ gain: value, connect() {} }); }
  const context = { AudioContext, HogClientTransport: { listen(type, fn) { assert.equal(type, 'hog:sound:settings'); receive = fn; } } }; context.window = context;
  run('hog-victory-sound.js', context);
  const first = context.HogVictorySound.play({ sound: true }); assert.equal(opened, 1);
  receive({ enabled: false }); assert.equal(closed, 1); first.close(); assert.equal(closed, 1);
  assert.equal(context.HogVictorySound.play({ sound: true }), null); assert.equal(opened, 1);
  receive({ enabled: true }); const second = context.HogVictorySound.play({ sound: false }); assert.equal(opened, 2); second.close(); assert.equal(closed, 2);
});
