const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(files) {
  const context = { HOG: { core: {} } }, root = path.resolve(__dirname, '..', '..', 'src', 'backend');
  files.forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file }));
  return context.HOG.core;
}

test('vereinheitlicht deutsche, englische und Schach-KI-Stufen', () => {
  const levels = load(['core/HogAiLevels.js']).aiLevels;
  assert.equal(levels.normalize('Leicht'), 'easy');
  assert.equal(levels.normalize('hard'), 'hard');
  assert.equal(levels.normalize('Stark'), 'strong');
  assert.equal(levels.normalize('Meister'), 'master');
  assert.equal(levels.normalize('unbekannt'), 'medium');
  assert.deepEqual(levels.profile('Schwer'), { mistakeRate: 0, depth: [6, 8], timeBudgetMs: 400, memory: 1024, iterations: 1500 });
  assert.deepEqual(levels.option(), { id: 'level', label: 'Schwierigkeit', values: ['easy', 'medium', 'hard'], labels: { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer' }, default: 'medium' });
});

test('die Suche bevorzugt einen unmittelbaren Gewinn mit Tiefenbonus', () => {
  const search = load(['core/HogBoardSearch.js']).searchBoard;
  const result = search({
    state: { turn: 'A' }, moves: () => ['win', 'lose'],
    apply: (state, move) => ({ turn: 'B', winner: move === 'win' ? 'A' : 'B' }),
    evaluate: () => 0, isTerminal: (state) => state.winner ? { winner: state.winner } : false,
    depth: 1, timeBudgetMs: 50, player: 'A'
  });
  assert.equal(result.move, 'win');
  assert.equal(result.score, 999999);
  assert.equal(result.depth, 1);
});

test('die Lobby-Hilfe ergänzt Optionen ohne die Vorlage zu verändern', () => {
  const core = load(['core/HogAiLevels.js', 'core/HogLobbyFactory.js']);
  const base = [{ id: 'opponent' }], options = core.withAiLevelOption(base, { id: 'opponent', value: 'Computer' });
  assert.deepEqual(base, [{ id: 'opponent' }]);
  assert.deepEqual(options[1], { id: 'level', label: 'Schwierigkeit', values: ['easy', 'medium', 'hard'], labels: { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer' }, default: 'medium', when: { id: 'opponent', value: 'Computer' } });
});

test('erzeugt und prueft serverautoritative W6-Werte mit einer injizierbaren Zufallsquelle', () => {
  const dice = load(['core/HogDice.js']).dice, source = [0, .2, .999]; let index = 0;
  assert.deepEqual(Array.from(dice.many(3, () => source[index++])), [1, 2, 6]);
  assert.equal(dice.one(() => .5), 4);
  assert.equal(dice.valid(6, 1), true);
  assert.equal(dice.valid([1, 6], 2), true);
  assert.equal(dice.valid([0, 7], 2), false);
  assert.equal(dice.valid([1], 2), false);
});

test('kapselt Zufallsfolgen fuer reproduzierbare Entscheidungen', () => {
  const random = load(['core/HogRandom.js']).createRandom((() => { const values = [-1, .4, .999, .2, .8]; let index = 0; return () => values[index++]; })());
  assert.equal(random.next(), 0);
  assert.equal(random.index(5), 2);
  assert.equal(random.pick(['a', 'b', 'c']), 'c');
  assert.equal(random.chance(.3), true);
  assert.deepEqual(Array.from(random.shuffle(['a', 'b', 'c'])).sort(), ['a', 'b', 'c']);
});

test('MCTS und der Zugtreiber wählen und sichern regelkonforme Züge ohne globale Promise-API', async () => {
  const scheduled = [], context = { HOG: { core: {} }, Date, Math, clearTimeout, setTimeout: (fn, delay) => { scheduled.push(delay); fn(); return {}; } };
  ['core/HogComputerTurns.js', 'core/HogMonteCarlo.js', 'core/HogAiView.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(path.resolve(__dirname, '..', '..', 'src', 'backend'), file), 'utf8'), context, { filename: file }));
  const mcts = context.HOG.core.monteCarlo.ismcts({ view: { value: 0 }, moves: () => ['good', 'bad'], determinize: (view) => view, apply: (state, move) => ({ move }), isTerminal: () => true, reward: (state) => state.move === 'good' ? 1 : 0, seat: 'a', iterations: 20, rng: () => 0 });
  assert.equal(mcts.move, 'good');
  assert.equal(context.HOG.core.aiView.assertNoHiddenAccess({ deck: ['a', 'b'], players: [{ id: 'a', cards: ['x'] }, { id: 'b', cards: ['y'] }] }, 'a', () => 'move'), true);
  const game = { id: 'game', turn: 'ai', phase: 'active' }, driver = context.HOG.core.computerTurns.createDriver({ delayMs: 0, isComputerTurn: (state) => state.turn === 'ai', chooseMove: () => 'legal', fallbackMove: () => 'fallback', applyMove: (state, move) => { state.move = move; state.turn = 'human'; } });
  driver.schedule(game, { seat: 'ai' });
  await Promise.resolve();
  assert.equal(game.move, 'legal');
  assert.equal(scheduled[0], 1600);
});

test('der Zugtreiber wartet zusätzlich auf die Zugdarstellung', () => {
  const scheduled = [], context = { HOG: { core: {} }, clearTimeout() {}, setTimeout: (fn, delay) => { scheduled.push({ fn: fn, delay: delay }); return {}; } };
  vm.runInNewContext(fs.readFileSync(path.join(path.resolve(__dirname, '..', '..', 'src', 'backend'), 'core/HogComputerTurns.js'), 'utf8'), context, { filename: 'HogComputerTurns.js' });
  context.HOG.core.computerTurns.createDriver({ delayMs: 120, animationMs: 280, isComputerTurn: () => true, chooseMove: () => 0, applyMove() {} }).schedule({ id: 'game', turn: 'ai', phase: 'active' });
  assert.equal(scheduled[0].delay, 1880);
});
