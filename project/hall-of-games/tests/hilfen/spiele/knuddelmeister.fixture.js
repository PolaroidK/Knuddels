// Fixture Knuddelmeister: Karten, Regeln, Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');


function setup(options) {
  const { HOG } = loadGame('knuddelmeister', options);
  const cards = HOG.game.MeisterCards, rules = HOG.game.createMeisterRules(cards);
  const match = HOG.game.createMeisterMatch(rules, HOG.game.createMeisterSnapshot(rules), list => list);
  const game = match.start([{ id: 'a', nick: 'Alex' }, { id: 'b', nick: 'Bea' }], { timeout: false }).game;
  const computer = HOG.game.createMeisterComputer(rules, HOG.core.aiLevels, { chance: () => false, pick: values => values[0] });
  return { HOG, cards, rules, match, game, computer, players: ['a', 'b'] };
}

const request = (game, move) => ({ ...move, matchId: game.id, ply: game.ply });

const grundtest = {
  start: random => setup({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.move(state.players.find(player => player !== state.game.turn), request(state.game, state.rules.actions(state.game)[0])),
  step: state => state.match.move(state.game.turn, request(state.game, state.computer.choose(state.game, 'easy'))),
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 40,
};

module.exports = { setup, request, grundtest };
