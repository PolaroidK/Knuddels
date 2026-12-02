// Fixture Knuddelrennen: Regeln, Match und Computer; Grundtest mit Bahnwahl (Draft) vor dem Rennen.
const { loadGame } = require('../backend');
const { people, rollGrundtest } = require('./knuddelgans.fixture');

function setup(options) {
  const { HOG } = loadGame('knuddelrennen', options);
  const rules = HOG.game.createKnuddelrennenRules();
  return { HOG, rules, match: HOG.game.createKnuddelrennenMatch(rules), computer: HOG.game.createKnuddelrennenComputer(rules) };
}

function start(count = 2, options) {
  const fixture = setup(options), { game } = fixture.match.start(people(count, 'r'));
  return { ...fixture, game, players: game.players.map(entry => entry.id) };
}

// Wählt der Reihe nach die angegebenen Bahnen.
function draft(state, lanes) { lanes.forEach((lane, index) => state.match.chooseLane(state.game.players[index].id, lane)); }

const base = rollGrundtest(options => start(2, options), 200);
const grundtest = { ...base, step(state) {
  const entry = state.game.players[state.game.turnIndex];
  return state.game.phase === 'draft' ? state.computer.draft(state.match, state.game, entry, 'hard') : state.computer.roll(state.match, entry);
} };

module.exports = { setup, start, draft, grundtest };
