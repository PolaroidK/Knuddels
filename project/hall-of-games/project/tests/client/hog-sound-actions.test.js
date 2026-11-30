const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../src/client');
const run = (file, context) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);

test('Arena spielt nur tatsächlich begonnene Würfe und keine Ergebnisanzeige', () => {
  const played = [], timers = [], preloaded = [];
  let active;
  const animation = { finish() { active = null; }, prepare(run) { active = run; }, isActive: run => active === run, begin() {}, show() {} };
  const window = { Promise, HogSound: { preload: names => preloaded.push(Array.from(names)), play: name => played.push(name) }, HogDiceArenaAnimation: animation, HogDiceArenaAssets: {
    makeSpecs: options => (options.values || []).map(value => ({ value, colour: 'red', set: 'player' })), configure() {}, preload() {}, SETS: {} } };
  run('app/hog-dice-arena.js', { window, Promise, setTimeout: fn => timers.push(fn) });
  assert.deepEqual(preloaded, []);
  window.HogDiceArena.roll({ board: {}, values: [4] }); window.HogDiceArena.roll({ board: {}, values: [3] });
  timers.splice(0).forEach(fn => fn()); assert.deepEqual(played, ['dice-roll']);
  window.HogDiceArena.show({}, [3]); assert.equal(played.length, 1);
  const requests = preloaded.length; assert.ok(requests > 0);
  window.HogDiceArena.roll({ board: {}, values: [2], sound: false }); timers.splice(0).forEach(fn => fn()); assert.equal(played.length, 1);
  assert.equal(preloaded.length, requests, 'Ein ausdrücklich stummer Wurf lädt keine Tondatei.');
  window.HogDiceArena.roll({ values: [3] }); timers.splice(0).forEach(fn => fn()); assert.equal(played.length, 1);
});

test('Lobby meldet nur neue Mitspielende der eigenen Partie und bleibt ohne Freigabe still', () => {
  for (const soundEffects of [true, false]) {
    const played = [], window = { Client: { pageData: { nick: 'Alex', lobby: { gameId: 'mau-mau', soundEffects } } }, HogSound: { preload() {}, play: name => played.push(name) } };
    run('app/hog-lobby-sounds.js', { window, Client: window.Client });
    const own = count => ({ id: 'mine', own: true, playerCount: count, players: ['Alex'] });
    window.HogLobbySounds.observe({ games: [own(1)] });
    window.HogLobbySounds.observe({ games: [own(2)] }); window.HogLobbySounds.observe({ games: [own(2)] });
    window.HogLobbySounds.observe({ games: [own(2), { id: 'other', playerCount: 3, players: ['Bea', 'Chris', 'Dora'] }] });
    window.HogLobbySounds.error();
    assert.deepEqual(played, soundEffects ? ['player-joined', 'action-error'] : []);
  }
});
