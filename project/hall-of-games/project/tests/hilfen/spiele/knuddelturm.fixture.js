// Fixture Knuddelturm: Turmgeometrie, Kontaktphysik, Match und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

function setup(options) {
  const { HOG } = loadGame('knuddelturm', options);
  const geometry = HOG.game.towerGeometry, physics = HOG.game.createTowerPhysics(geometry);
  return { HOG, geometry, physics, match: HOG.game.createKnuddelturmMatch(geometry, physics), computer: HOG.game.createTowerComputer(physics) };
}

function start(options, entries = [{ id: '1', nick: 'Alex' }, { id: '2', nick: 'Momo' }]) {
  const fixture = setup(options), { game } = fixture.match.start(entries);
  return { ...fixture, game, players: entries.map(entry => entry.id) };
}

const grundtest = {
  start: random => start({ random }),
  view: (state, player) => state.match.snapshot(state.game, player),
  invalid: state => state.match.select(state.players.find(player => player !== state.game.turn), 'tower-1-0'),
  // Ein Zug besteht aus Auswahl, Herausziehen und Ablage des vom Computer gewählten Klotzes.
  step(state) {
    const id = state.game.turn, move = state.computer.choose(state.game, 'easy');
    for (const result of [state.match.select(id, move.blockId), state.match.pull(id, move.direction, move.force)]) {
      if (result.error || result.finished) return result;
    }
    return state.match.place(id, move.layer, move.slot);
  },
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 6,
};

module.exports = { setup, start, grundtest };
