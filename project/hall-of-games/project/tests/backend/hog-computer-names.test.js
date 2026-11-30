const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createPublisher(values) {
  const random = values.slice();
  const math = Object.create(Math);
  math.random = () => random.length ? random.shift() : 0;
  const context = { HOG: { core: {} }, Math: math };
  const core = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core');
  ['HogRandom.js', 'HogComputerNames.js', 'HogSessionPublisher.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(core, file), 'utf8'), context, { filename: file }));
  return context.HOG.core;
}

test('vergibt beim Öffnen einer Computerpartie zufällige, eindeutige Namen', () => {
  const core = createPublisher([0, 0]), game = { players: [{ id: 'alex', nick: 'Alex' }, { id: 'first', nick: 'Mika (KI)', computer: true, level: 'easy' }, { id: 'second', nick: 'Nora (KI)', computer: true, level: 'hard' }] }, sessions = {};
  core.openGameTables(game, sessions, () => null, true);
  assert.equal(game.players[1].nick, 'Ari (KI, leicht)');
  assert.equal(game.players[2].nick, 'Caro (KI, schwer)');
  core.openGameTables(game, sessions, () => null, true);
  assert.equal(game.players[1].nick, 'Ari (KI, leicht)');
});
