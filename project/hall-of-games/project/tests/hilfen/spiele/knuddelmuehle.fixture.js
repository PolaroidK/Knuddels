// Fixture Knuddelmühle: Match mit Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function start(options, players = [{ id: 'a', nick: 'Alex', colour: 'blue' }, { id: 'b', nick: 'Bea', colour: 'red' }]) {
  const { HOG } = loadGame('knuddelmuehle', options);
  const match = HOG.game.createKnuddelmuehleMatch();
  return { HOG, match, computer: HOG.game.createKnuddelmuehleComputer(), game: match.start(players).game, players: players.map(entry => entry.id) };
}

function act(state, playerId, action) {
  if (action.type === 'place') return state.match.place(playerId, action.point);
  return state.match.move(playerId, action.from, action.to);
}

const grundtest = {
  // Beide Plätze spielt der Computer auf leichter Stufe.
  start: random => start({ random }, [{ id: 'a', nick: 'Alex', computer: true }, { id: 'b', nick: 'Bea', computer: true }]),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.place(state.players.find(player => player !== state.game.turn), 0),
  step(state) {
    const { game, match } = state, legal = match.snapshot(game, game.turn).legal;
    if (legal.type === 'remove') return match.capture(game.turn, legal.points[0]);
    return act(state, game.turn, state.computer.plan(game, 'easy', game.turn).action);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 60,
};

module.exports = { start, grundtest };
