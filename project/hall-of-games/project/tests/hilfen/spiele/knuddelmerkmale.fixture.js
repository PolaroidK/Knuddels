// Fixture Knuddelmerkmale: Match mit Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function start(options, players = [{ id: 'a', nick: 'Alex' }, { id: 'b', nick: 'Bea' }]) {
  const { HOG } = loadGame('knuddelmerkmale', options);
  const match = HOG.game.createKnuddelmerkmaleMatch();
  return { HOG, match, computer: HOG.game.createKnuddelmerkmaleComputer(match), game: match.start(players).game, players: players.map(entry => entry.id) };
}

const act = (state, playerId, plan) => plan.type === 'choose' ? state.match.choose(playerId, plan.piece) : state.match.place(playerId, plan.field);

const grundtest = {
  // Beide Plätze spielt der Computer, damit seine Planung jeden Zug liefert.
  start: random => start({ random }, [{ id: 'a', nick: 'Alex', computer: true }, { id: 'b', nick: 'Bea', computer: true }]),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.choose(state.players.find(player => player !== state.game.turn), state.game.available[0]),
  step: state => act(state, state.game.turn, state.computer.plan(state.game, 'easy', state.game.turn)),
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 40,
};

module.exports = { start, grundtest };
