// Stufe 1: gemeinsame KI- und Zufallsbausteine (Stufen, Zufall, W6, Suche, Zugtreiber, Computernamen).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, plain } = require('../hilfen/backend');

const sequence = values => { let index = 0; return () => values[index++ % values.length]; };

test('vereinheitlicht deutsche, englische und Schach-KI-Stufen', () => {
  const { aiLevels } = loadBackend([]).HOG.core;
  for (const [input, expected] of [['Leicht', 'easy'], ['hard', 'hard'], ['Stark', 'strong'], ['Meister', 'master'], ['unbekannt', 'medium']]) {
    assert.equal(aiLevels.normalize(input), expected, input);
  }
});

test('Zufall ist injizierbar und begrenzt, W6-Werte sind serverseitig prüfbar', () => {
  const { HOG } = loadBackend([]), random = HOG.core.createRandom(sequence([-1, .4, .999, .2]));
  assert.deepEqual([random.next(), random.index(5), random.pick(['a', 'b', 'c']), random.chance(.3)], [0, 2, 'c', true]);
  const dice = HOG.core.dice;
  assert.deepEqual(plain(dice.many(3, sequence([0, .2, .999]))), [1, 2, 6]);
  for (const [values, count, valid] of [[6, 1, true], [[1, 6], 2, true], [[0, 7], 2, false], [[1], 2, false]]) assert.equal(dice.valid(values, count), valid, JSON.stringify(values));
});

test('Suche, MCTS und Zugtreiber wählen regelkonforme Züge', async () => {
  const { HOG } = loadBackend(['core/HogComputerTurns.js'], { globals: { setTimeout: fn => { fn(); return {}; }, clearTimeout() {} } });
  const search = HOG.core.searchBoard({ state: { turn: 'A' }, moves: () => ['win', 'lose'], apply: (state, move) => ({ turn: 'B', winner: move === 'win' ? 'A' : 'B' }),
    evaluate: () => 0, isTerminal: state => state.winner ? { winner: state.winner } : false, depth: 1, timeBudgetMs: 50, player: 'A' });
  assert.equal(search.move, 'win');
  const mcts = HOG.core.monteCarlo.ismcts({ view: {}, moves: () => ['good', 'bad'], determinize: view => view, apply: (state, move) => ({ move }), isTerminal: () => true,
    reward: state => state.move === 'good' ? 1 : 0, seat: 'a', iterations: 20, rng: () => 0 });
  assert.equal(mcts.move, 'good');
  const game = { id: 'game', turn: 'ai', phase: 'active' };
  HOG.core.computerTurns.createDriver({ delayMs: 0, isComputerTurn: state => state.turn === 'ai', chooseMove: () => 'legal', fallbackMove: () => 'fallback',
    applyMove: (state, move) => { state.move = move; state.turn = 'human'; } }).schedule(game, { seat: 'ai' });
  await Promise.resolve();
  assert.equal(game.move, 'legal');
});

test('vergibt Computergegnern beim Öffnen zufällige, eindeutige und stabile Namen', () => {
  const { HOG } = loadBackend(['core/HogSessionPublisher.js'], { random: sequence([0, 0]) });
  const game = { players: [{ id: 'alex', nick: 'Alex' }, { id: 'a', nick: 'Mika (KI)', computer: true, level: 'easy' }, { id: 'b', nick: 'Nora (KI)', computer: true, level: 'hard' }] };
  HOG.core.openGameTables(game, {}, () => null, true);
  const names = game.players.map(entry => entry.nick);
  assert.deepEqual(names, ['Alex', 'Ari (KI, leicht)', 'Caro (KI, schwer)']);
  HOG.core.openGameTables(game, {}, () => null, true);
  assert.deepEqual(game.players.map(entry => entry.nick), names);
});
