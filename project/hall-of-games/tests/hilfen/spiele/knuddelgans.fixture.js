// Fixture Knuddelgans: Regeln und Match; enthält den gemeinsamen Grundtest-Adapter der Würfelbrettspiele (auch Knuddelleiter).
const { loadGame } = require('../backend');

const COLOURS = ['red', 'yellow', 'blue', 'green'];
const people = (count, prefix) => Array.from({ length: count }, (_, index) => ({ id: prefix + (index + 1), nick: 'P' + (index + 1), colour: COLOURS[index] }));

function setup(options) {
  const { HOG } = loadGame('knuddelgans', options);
  const rules = HOG.game.createKnuddelgansRules();
  return { HOG, rules, match: HOG.game.createKnuddelgansMatch(rules), computer: HOG.game.createKnuddelgansComputer() };
}

function start(count = 2, options) {
  const fixture = setup(options), { game } = fixture.match.start(people(count, 'g'));
  return { ...fixture, game, players: game.players.map(entry => entry.id) };
}

// Setzt die Person an den Zug, ohne einen Wurf auszulösen.
function turn(game, entry) { game.turnIndex = game.players.indexOf(entry); game.phase = 'roll'; }

// Gemeinsamer Adapter für Würfelbrettspiele mit match.roll(id) und game.turnIndex.
function rollGrundtest(begin, maxSteps) {
  const current = state => state.game.players[state.game.turnIndex];
  return {
    start: random => begin({ random }),
    view: (state, player) => state.match.snapshot(state.game, player),
    invalid: state => state.match.roll(state.players.find(player => player !== current(state).id)),
    step: state => state.computer.roll(state.match, current(state)),
    finished: state => state.game.phase === 'finished',
    finish: state => state.match.resign(state.players[0]),
    resume: (state, player) => state.match.getGame(player),
    maxSteps,
  };
}

const grundtest = rollGrundtest(options => start(2, options), 120);

module.exports = { setup, start, turn, people, rollGrundtest, grundtest };
