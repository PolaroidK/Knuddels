const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');
function fixture() {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelpoker/index.html'), 'utf8')), sent = [], plays = [];
  let receive, receiveError, settled, renderer, actions;
  const context = { document, HogPlayerDiceColours: { activate() {} }, HogVictoryFireworks: { play() {} },
    HogResignConfirmation: { attach(button, callback) { button.addEventListener('click', callback); return { reset() {} }; } },
    HogDiceRoll: { show() {}, play(values, render, done, options) { plays.push(Array.from(values)); done(); settled = options.onSettled; } },
    HogKnuddelpokerTransport: { onState(fn) { receive = fn; }, onError(fn) { receiveError = fn; }, connect() {} } };
  for (const name of ['roll', 'bank', 'nextRound', 'resign', 'replay']) context.HogKnuddelpokerTransport[name] = value => { sent.push([name, value && Array.from(value)]); return true; };
  context.window = context;
  for (const file of ['app/hog-board-result.js', 'app/hog-victory.js', 'app/game-notice.js', ...['scoreboard', 'result', 'renderer', 'interactions'].map(name => 'games/knuddelpoker/app/knuddelpoker-' + name + '.js')]) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  context.HogBoardResult.install(document);
  const createRenderer = context.HogKnuddelpokerRenderer.create, createActions = context.HogKnuddelpokerInteractions.create;
  context.HogKnuddelpokerRenderer.create = () => (renderer = createRenderer());
  context.HogKnuddelpokerInteractions.create = view => (actions = createActions(view));
  vm.runInNewContext(fs.readFileSync(path.join(root, 'games/knuddelpoker/app/knuddelpoker-game.js'), 'utf8'), context);
  const players = [{ id: 'a', nick: 'Anna', total: 0 }, { id: 'b', nick: 'Ben', total: 0, computer: true }];
  const state = { id: 'poker', phase: 'active', player: players[0], players, ranking: null, turn: 'you', turnId: 'a', turnNick: 'Anna', turnColour: 'red', round: 1, rounds: 7, rolls: 0, rollToken: 0, currentDice: [], currentHeld: [], currentHand: null, canBank: false };
  return { document, sent, plays, state, renderer, actions, node: id => document.getElementById(id), render: receive, error: receiveError, settle() { const done = settled; settled = null; done(); } };
}
function rolled(f) { return { ...f.state, rolls: 1, rollToken: 1, currentDice: [2, 2, 3, 4, 5], currentHand: { id: 'pair', label: 'Ein Paar', tie: [2], points: 1 }, canBank: true }; }
test('Poker sperrt sofort nach Versand und bis zum Ende der Ergebnisbewegung', () => {
  const f = fixture(); f.render(f.state); f.node('roll').dispatch('click'); f.node('roll').dispatch('click');
  assert.deepEqual(f.sent, [['roll', []]]); assert.equal(f.node('roll').disabled, true);
  f.render(rolled(f)); assert.equal(f.node('roll').disabled, true); assert.equal(f.node('bank').disabled, true);
  f.node('roll').dispatch('click'); f.node('bank').dispatch('click'); f.actions.toggle(0);
  assert.equal(f.sent.length, 1); assert.equal(f.actions.selected().length, 0);
  f.settle(); assert.equal(f.node('bank').disabled, false); assert.equal(f.node('roll').disabled, false);
  f.node('bank').dispatch('click'); f.node('bank').dispatch('click');
  assert.deepEqual(f.sent.at(-1), ['bank', undefined]); assert.equal(f.sent.length, 2);
});
test('Poker übernimmt nur existierende Würfel in die Halteauswahl', () => {
  const f = fixture(); f.render(rolled(f)); f.actions.toggle(-1); f.actions.toggle(5); f.actions.toggle(1.5);
  assert.equal(f.actions.selected().length, 0); f.actions.toggle(0);
  assert.deepEqual(Array.from(f.actions.selected()), [0]);
  assert.equal(f.node('held-dice').querySelector('.die').getAttribute('aria-pressed'), 'true');
  f.node('roll').dispatch('click'); assert.deepEqual(f.sent, [['roll', [0]]]);
});
test('Rundenergebnis erscheint erst nach Landung, mit genau einer Szene und nächster Runde', () => {
  const f = fixture(); f.render(f.state); const next = rolled(f); f.render(next);
  f.render({ ...next, phase: 'round-result', roundResult: { winners: ['a'], label: 'Ein Paar', points: 1 } });
  assert.equal(f.node('event-result').hidden, true); f.settle();
  assert.equal(f.node('event-result').hidden, false); assert.equal(f.node('hint').textContent, '');
  assert.equal(f.document.querySelectorAll('.hog-board-result').length, 1);
  assert.equal(f.node('next-round').parentNode.className, 'hog-board-result-actions');
  f.node('next-round').dispatch('click'); f.node('next-round').dispatch('click');
  assert.deepEqual(f.sent, [['nextRound', undefined]]);
});
test('Fehler ersetzt die Handlungsanzeige und gibt gesperrte Aktionen wieder frei', () => {
  const f = fixture(); f.render(rolled(f)); f.node('bank').dispatch('click'); f.error({ message: 'Die Hand konnte nicht gesichert werden.' });
  assert.equal(f.node('hint').textContent, 'Die Hand konnte nicht gesichert werden.');
  assert.equal(f.node('bank').disabled, false);
  f.render({ ...rolled(f), notice: 'Die Hall of Games startet gleich neu.' });
  assert.equal(f.node('hint').textContent, 'Die Hall of Games startet gleich neu.');
});
test('Nach Finale bleiben keine Zughinweise und alten Spielaktionen aktiv', () => {
  const f = fixture(); f.render(f.state);
  f.render({ ...f.state, phase: 'finished', round: 7, ranking: [{ id: 'a', nick: 'Anna', total: 8 }, { id: 'b', nick: 'Ben', total: 4 }], notice: 'Anna gewinnt.' });
  assert.equal(f.node('hint').textContent, '');
  assert.equal(f.node('event-copy').textContent, 'Alle 7 Runden gespielt.');
  assert.equal(f.node('bank').disabled, true); assert.equal(f.node('roll').disabled, true);
  f.node('roll').dispatch('click'); f.node('bank').dispatch('click'); f.node('resign').dispatch('click');
  assert.equal(f.sent.length, 0); f.node('replay').dispatch('click'); assert.equal(f.sent[0][0], 'replay');
});

test('eigene Aufgabe bei weiterlaufender Partie ist ein persönlicher Abschluss mit Lobbyaktion', () => {
  const f = fixture(); f.render(f.state);
  f.render({ ...f.state, phase: 'finished', personalExit: true, ranking: null });
  assert.equal(f.node('event-title').textContent, 'Du hast aufgegeben');
  assert.equal(f.node('event-copy').textContent, 'Die anderen spielen weiter.');
  assert.equal(f.node('replay').hidden, false); assert.equal(f.node('hint').textContent, '');
  f.node('replay').dispatch('click'); assert.equal(f.sent[0][0], 'replay');
});
