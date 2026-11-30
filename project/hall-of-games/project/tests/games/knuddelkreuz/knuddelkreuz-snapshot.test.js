const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..', '..');
function load(context, file) { vm.runInNewContext(fs.readFileSync(path.join(root, 'src', 'backend', 'games', 'knuddelkreuz', 'domain', file), 'utf8'), context, { filename: file }); }

test('kennzeichnet die persönliche weiße Entscheidung unabhängig vom aktiven Würfler', () => {
  const context = { HOG: { game: {}, core: {} }, Math: { floor: Math.floor, random: () => 0 } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'src', 'backend', 'core', 'HogDice.js'), 'utf8'), context, { filename: 'HogDice.js' });
  load(context, 'KnuddelkreuzRules.js'); load(context, 'KnuddelkreuzParticipants.js'); load(context, 'KnuddelkreuzMatch.js'); load(context, 'KnuddelkreuzSnapshot.js');
  const rules = context.HOG.game.createKnuddelkreuzRules(), match = context.HOG.game.createKnuddelkreuzMatch(rules), snapshot = context.HOG.game.createKnuddelkreuzSnapshot(rules);
  const game = match.start([{ id: 'human', nick: 'TestUser' }, { id: 'computer', nick: 'Kreuz-KI', computer: true }]).game;
  match.roll('human');
  assert.equal(snapshot(game, 'human').player.id, 'human');
  assert.equal(snapshot(game, 'human').canRespondWhite, true);
  match.passWhite('human');
  assert.equal(snapshot(game, 'human').canRespondWhite, false);
});
