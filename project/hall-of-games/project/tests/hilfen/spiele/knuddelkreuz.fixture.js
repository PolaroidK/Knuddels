// Fixture Knuddelkreuz: Regeln, Match mit vorgegebenen Würfeln, Snapshot und Computer sowie der Grundtest-Adapter.
const { loadGame } = require('../backend');

// dice: Würfelwerte 1–6 in Wurfreihenfolge (weiß, weiß, rot, gelb, grün, blau); ohne Angabe gesteuerter Zufall.
function setup({ dice, random } = {}) {
  const { HOG, context } = loadGame('knuddelkreuz', { random });
  const rules = HOG.game.createKnuddelkreuzRules(), values = dice && dice.slice();
  const match = HOG.game.createKnuddelkreuzMatch(rules, values ? () => (values.shift() - 1) / 6 : context.Math.random);
  return { HOG, rules, match, snapshot: HOG.game.createKnuddelkreuzSnapshot(rules), computer: HOG.game.createKnuddelkreuzComputer() };
}

function start(count = 2, options) {
  const fixture = setup(options), names = ['Alex', 'Bea', 'Chris', 'Dana'];
  const { game } = fixture.match.start(names.slice(0, count).map((nick, index) => ({ id: index + 1, nick })));
  return { ...fixture, game, players: game.players.map(entry => entry.id) };
}

// Setzt einen festen Wurf und öffnet die Farbentscheidung der aktiven Person.
function colourPhase(game, white = [1, 1], colours = { red: 1, yellow: 1, green: 1, blue: 1 }) {
  game.phase = 'colour'; game.turn = '1'; game.dice = { white, colours };
}

// Nächste offene Entscheidung im Ablauf, wie sie der Computerablauf der Events trifft.
function step(state) {
  const { game, match, snapshot, computer } = state;
  if (game.phase === 'roll') return match.roll(game.turn);
  if (game.phase === 'white') {
    const entry = game.players.find(item => !item.resigned && !game.whiteResponses[item.id]);
    const choice = computer.chooseWhite(snapshot(game, entry.id), 'hard');
    return choice ? match.white(entry.id, choice.rowId) : match.passWhite(entry.id);
  }
  const choice = computer.chooseColour(snapshot(game, game.turn), 'hard');
  return choice ? match.colour(game.turn, choice.rowId, choice.whiteIndex) : match.passColour(game.turn);
}

const grundtest = {
  start: random => start(2, { random }),
  view: (state, player) => state.snapshot(state.game, player),
  invalid: state => state.match.roll(state.players.find(player => player !== state.game.turn)),
  step,
  finished: state => state.game.phase === 'finished',
  finish: state => state.match.resign(state.players[0]),
  resume: (state, player) => state.match.getGame(player),
  maxSteps: 200,
};

module.exports = { setup, start, colourPhase, grundtest };
