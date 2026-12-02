// Stufe 1: gemeinsame Würfelbausteine – Brett-Würfelarena, Würfelbecher und 3D-Würfelassets – ohne Physikschleifen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { arenaFixture } = require('../hilfen/dice-arena');

const client = path.resolve(__dirname, '../../src/client');

test('die Brett-Würfelarena würfelt in der Farbe der aktiven Person, landet auf den Serverwerten und räumt auf', () => {
  const f = arenaFixture({ game: 'knuddelgans' }), events = []; let landed;
  f.window.HogDiceArena.roll({ board: f.board, values: [2, 5], colours: ['blue', 'yellow'],
    onLand(result) { events.push('land'); landed = f.document.body.querySelectorAll('.hog-dice3d').map(node => [node.getAttribute('data-hog-dice-colour'), node.getAttribute('aria-label')]); },
    onDone() { events.push('done'); } });
  f.advance(5000);
  assert.deepEqual(events, ['land', 'done']);
  assert.deepEqual(landed, [['blue', 'Würfel 1: 2'], ['yellow', 'Würfel 2: 5']]);
  f.window.HogDiceArena.clear();
  assert.equal(f.document.body.children.length, 0); assert.equal(f.frames.size, 0); assert.deepEqual(events, ['land', 'done']);
});

test('die Würfelarena pausiert im Hintergrund und gibt erst nach dem sichtbar vollständigen Wurf frei', () => {
  const f = arenaFixture(); let done = 0;
  f.window.HogDiceArena.roll({ board: f.board, values: [3], onDone() { done++; } });
  f.advance(100); f.hidden(true); f.advance(10000); assert.equal(done, 0);
  f.hidden(false); f.advance(5000); assert.equal(done, 1);
});

test('der Würfelbecher nutzt nur die freigegebenen Farbsätze und zeigt genau die vorgegebenen Ergebnisse', async () => {
  const records = [], timers = [];
  const dice = ['cross-die white rolling', 'cross-die red rolling', 'cross-die blue rolling'].map(className => ({ className, parentNode: {}, style: {}, getAttribute: () => null }));
  const Node = function () {}, body = Object.create(Node.prototype); body.nodeType = 1; body.getAttribute = () => 'white,red,yellow,green,blue';
  const document = { body, querySelectorAll: selector => selector.includes('.rolling') ? dice.filter(die => /\brolling\b/.test(die.className)) : dice };
  const window = { document, Node, addEventListener() {}, MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    HogDice3DValueHighlight: { mark() {} },
    HogDice3D: { config() {}, preload: selected => records.push({ type: 'preload', selected: Array.from(selected) }),
      create: (parent, options) => { records.push({ type: 'create', color: options.color }); return { element: { style: {} }, roll: (value, rollOptions) => { records.push({ type: 'roll', value, seed: rollOptions && rollOptions.seed }); return Promise.resolve(value); }, destroy() {} }; } } };
  const context = { Promise, Math, setTimeout: callback => timers.push(callback), document, window };
  for (const file of ['hog-dice3d-assets.js', 'hog-dice-result-motion.js']) vm.runInNewContext(fs.readFileSync(path.join(client, 'app', file), 'utf8'), context);
  context.HogDiceResultMotion = window.HogDiceResultMotion;
  vm.runInNewContext(fs.readFileSync(path.join(client, 'app', 'hog-dice-roll.js'), 'utf8'), context);
  let finished = 0; window.HogDiceRoll.play([1, 4, 6], () => {}, () => { finished++; });
  for (let round = 0; round < 5; round++) { await new Promise(resolve => setImmediate(resolve)); timers.splice(0).forEach(callback => callback()); }
  assert.deepEqual(records.find(entry => entry.type === 'preload').selected, ['white', 'red', 'yellow', 'green', 'blue']);
  assert.deepEqual(records.filter(entry => entry.type === 'create').map(entry => entry.color), ['white', 'red', 'blue']);
  const rolls = records.filter(entry => entry.type === 'roll');
  assert.deepEqual(rolls.map(entry => entry.value), [1, 4, 6]); assert.ok(rolls.every(entry => Number.isInteger(entry.seed)));
  assert.equal(finished, 1);
});

test('3D-Würfel haben gegenüberliegende Flächen mit Summe sieben und Texturen in allen acht Spielerfarben', () => {
  const images = [], context = { Math, Image: function Image() { images.push(this); }, window: {}, console, Promise, clearTimeout() {}, cancelAnimationFrame() {},
    document: { body: { getAttribute: () => 'player' } } };
  context.window.HogClientRandom = { next: () => .5 };
  for (const file of ['hog-dice3d-math.js', 'hog-dice3d-assets.js', 'hog-dice3d-scene.js', 'hog-dice3d.js', 'hog-dice-arena-assets.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(client, 'app', file), 'utf8'), context, { filename: file });
  }
  const faces = context.window.HogDice3D._internals.FACES;
  assert.deepEqual(Array.from(faces, face => face.v).sort(), [1, 2, 3, 4, 5, 6]);
  for (const pair of [[0, 1], [2, 3], [4, 5]]) assert.equal(faces[pair[0]].v + faces[pair[1]].v, 7);
  const assets = context.window.HogDiceArenaAssets;
  for (const colour of ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise']) {
    assert.equal(assets.colour('player', colour), colour);
    // Gelb teilt sich die Texturen mit dem klassischen Satz.
    const file = colour === 'yellow' ? face => `hog-classic-3d/hog-classic-3d-yellow-${face}.png` : face => `player/knuddelkreuz-${colour}-${face}.png`;
    for (let face = 1; face <= 6; face++) assert.ok(fs.existsSync(path.join(client, 'assets/dice', file(face))), file(face));
  }
  assert.equal(assets.colour('player', 'cyan'), 'turquoise');
  context.window.HogDice3D.config({ basePath: 'dice/' }); context.window.HogDice3D.preload(['white']);
  assert.ok(images.length === 6 && images.every(image => /^dice\/hog-classic-3d-white-[1-6]\.png$/.test(image.src)), 'Nur die angeforderte Farbserie wird geladen.');
});
