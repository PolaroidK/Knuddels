const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..', 'src', 'client', 'app');

function arena(options) {
  const window = { console, HogClientRandom: { next: () => .5 }, HogDice3D: { colors: ['red', 'blue', 'green', 'yellow', 'white', 'pink', 'turquoise', 'orange', 'purple'], config() {}, preload() {} }, removeEventListener() {}, addEventListener() {} };
  if (options && options.genericAssetPath) {
    window.HogDiceAssetPath = function (config, colour, face) {
      return config.basePath + config.prefix + colour + '-' + face + (config.ext || '.png');
    };
  }
  const context = { window, console, Math, Promise, Image: function Image() {}, clearTimeout() {}, cancelAnimationFrame() {}, document: { body: { getAttribute() { return 'player'; } } } };
  ['hog-dice-arena-assets.js', 'hog-dice-arena-layout.js', 'hog-dice-arena-tray.js', 'hog-dice-arena-animation.js', 'hog-dice-arena.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  return { dice: window.HogDiceArena, window };
}

test('stellt die wiederverwendbare Brettspiel-Würfelarena mit trayloser Dauer bereit', () => {
  const result = arena();
  const dice = result.dice;
  ['roll', 'show', 'finish', 'clear', 'preload', 'estimate'].forEach((name) => assert.equal(typeof dice[name], 'function'));
  assert.equal(dice.estimate(2), 2204);
  assert.equal(dice.estimate(2, { collect: true }), 2757);
  assert.ok(dice.sets.player);
  assert.ok(dice.sets['hog-classic-3d']);
  assert.equal(typeof result.window.HogDiceAssetPath, 'function');
});

test('bewahrt die acht Spielerfarben auch in den 3D-Würfelassets', () => {
  const assets = arena().window.HogDiceArenaAssets;
  ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'].forEach((colour) => {
    assert.equal(assets.colour('player', colour), colour);
  });
  assert.equal(assets.colour('player', 'cyan'), 'turquoise');
  for (let face = 1; face <= 6; face += 1) {
    assert.equal(fs.existsSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'assets', 'dice', 'player', 'knuddelkreuz-turquoise-' + face + '.png')), true);
  }
});

test('löst alle Arena-Würfelfarben trotz zuvor installiertem Standardresolver aus vorhandenen Textursätzen auf', () => {
  const result = arena({ genericAssetPath: true });
  const assets = result.window.HogDiceArenaAssets;
  let config;
  result.window.HogDice3D.config = function (next) { config = next; };
  assets.configure('player');
  const roots = {
    yellow: ['hog-classic-3d', 'hog-classic-3d-yellow-'],
    red: ['player', 'knuddelkreuz-red-'],
    blue: ['player', 'knuddelkreuz-blue-'],
    green: ['player', 'knuddelkreuz-green-'],
    orange: ['player', 'knuddelkreuz-orange-'],
    purple: ['player', 'knuddelkreuz-purple-'],
    pink: ['player', 'knuddelkreuz-pink-'],
    turquoise: ['player', 'knuddelkreuz-turquoise-']
  };
  Object.keys(roots).forEach((colour) => {
    for (let face = 1; face <= 6; face += 1) {
      const resolved = result.window.HogDiceAssetPath(config, colour, face);
      assert.equal(resolved, '../../assets/dice/' + roots[colour][0] + '/' + roots[colour][1] + face + '.png');
      assert.equal(fs.existsSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'assets', 'dice', resolved.slice('../../assets/dice/'.length))), true);
    }
  });
});

test('berechnet eine 3D-taugliche Würfelgröße aus der kurzen Brettseite', () => {
  const layout = arena().window.HogDiceArenaLayout;
  const twoDice = layout.dieSize(800, 600, 2);
  const manyDice = layout.dieSize(800, 600, 8);
  assert.ok(Math.abs(twoDice - 40.8) < .0001);
  assert.ok(manyDice < twoDice);
  assert.equal(layout.dieSize(200, 100, 1), 34);
  assert.equal(layout.dieSize(4000, 2000, 1), 80);
  assert.equal(layout.dieSize(800, 600, 1, .05), 34);
});

test('registriert eigene Symbolflächen über denselben Arena- und Physikvertrag', () => {
  const {dice,window}=arena();
  dice.registerSet('symbol-test',{basePath:'assets/custom/',prefix:'route-',colours:['white','red'],fallback:'white'});
  const specs=window.HogDiceArenaAssets.makeSpecs({set:'symbol-test',values:[1,6],colours:['white','red']});
  assert.equal(specs[0].set,'symbol-test');assert.equal(specs[1].colour,'red');
  let config;window.HogDice3D.config=next=>{config=next;};window.HogDiceArenaAssets.configure('symbol-test');
  assert.equal(window.HogDiceAssetPath(config,'red',6),'assets/custom/route-red-6.png');
  assert.throws(()=>dice.registerSet('player',{basePath:'x',prefix:'x',colours:['red'],fallback:'red'}));
  assert.throws(()=>dice.registerSet('invalid',{basePath:'x',prefix:'x',colours:['unknown'],fallback:'unknown'}));
  assert.equal(dice.sets.player.basePath,'../../assets/dice/player/');
});
