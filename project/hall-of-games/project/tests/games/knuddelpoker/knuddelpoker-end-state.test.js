const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
function fixture() {
  const root = path.resolve(__dirname, '../../../src/client'), document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelpoker/index.html'), 'utf8')), effects = [];
  const context = { document, HogVictoryFireworks: { play(options) { effects.push(options); } } }; context.window = context;
  for (const file of ['app/hog-victory.js', ...['scoreboard', 'result', 'renderer'].map(name => 'games/knuddelpoker/app/knuddelpoker-' + name + '.js')]) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  const players = [{ id: 'a', nick: 'Anna', total: 8 }, { id: 'b', nick: 'Bot', total: 0, computer: true }];
  return { document, effects, renderer: context.HogKnuddelpokerRenderer.create(), actions: { selected: () => [], toggle() {} }, state: { id: 'poker', phase: 'active', player: players[0], players, ranking: players, turnId: 'b', turn: 'opponent', turnNick: 'Bot', round: 7, rounds: 7, rolls: 0, currentDice: [] } };
}
test('Poker beendet Zugmarkierung, alle Aktionen und doppelte Gewinntexte nach Ende', () => {
  const f = fixture(); f.renderer.render(f.state, f.actions);
  assert.equal(f.document.getElementById('players').querySelectorAll('.turn').length, 1);
  const end = { ...f.state, phase: 'finished', notice: 'Anna gewinnt.' };
  f.renderer.render(end, f.actions); f.renderer.render(end, f.actions);
  assert.equal(f.document.getElementById('players').querySelectorAll('.turn').length, 0);
  assert.doesNotMatch(f.document.getElementById('players').textContent, /am Zug|wartet/);
  assert.equal(f.effects.length, 1); assert.equal(f.effects[0].container, f.document.getElementById('event-result'));
  for (const id of ['roll', 'bank', 'next-round']) assert.equal(f.document.getElementById(id).disabled, true);
});
test('Poker startet bei Gleichstand und Niederlage kein Gewinnfeuerwerk', () => {
  for (const totals of [[8,8], [0,8]]) {
    const f = fixture(); f.state.players.forEach((player, index) => { player.total = totals[index]; }); f.state.ranking = f.state.players.slice().sort((a,b) => b.total-a.total);
    f.renderer.render({ ...f.state, phase: 'finished' }, f.actions); assert.equal(f.effects.length, 0);
  }
});
