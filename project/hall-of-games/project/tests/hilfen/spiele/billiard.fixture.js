// Fixture Billard (8-Ball) und gemeinsame Pooltechnik: Stöße werden mit festem, vom Client gemeldetem
// Ergebnis aufgelöst, ohne Physiksimulation. Die Varianten 9-Ball, Snooker und Speedball nutzen pool().
const { loadBackend, gameFiles } = require('../backend');
const { createClock } = require('../../../../../tools/testing/clock.cjs');

const factories = { billiard: 'createEightBallMatch', 'nine-ball': 'createNineBallMatch', snooker: 'createSnookerMatch', speedball: 'createSpeedballMatch' };

function setup(id = 'billiard', options = {}) {
  // Speedball baut auf dem 8-Ball-Stand und der 8-Ball-Stoßauflösung auf.
  const files = id === 'speedball' ? [...gameFiles('billiard'), ...gameFiles(id).filter(file => file.startsWith('games/'))] : gameFiles(id);
  // Steuerbare Uhr: Zugzeiten und Speedball-Gesamtzeit laufen nur über clock.advance(ms).
  const clock = options.clock ?? createClock();
  const { HOG } = loadBackend(files, { ...options, globals: { Date: clock.Date, ...options.globals } });
  return { HOG, clock, match: HOG.game[factories[id]]() };
}

// Startet eine Onlinepartie Alex (1) gegen Bea (2); Speedball ist ein Einzelspiel.
function start(id = 'billiard', options = {}) {
  const fixture = setup(id, options);
  const game = id === 'speedball' ? fixture.match.enter('1', 'Alex').game
    : fixture.match.startOnline([{ id: 1, nick: 'Alex' }, { id: 2, nick: 'Bea' }], options.settings).game;
  return { ...fixture, game, players: id === 'speedball' ? ['1'] : ['1', '2'] };
}

const cueBall = game => game.board.balls.find(ball => ball.id === 'cue');

// Stoß der Person am Zug von der aktuellen Position der Weißen.
function shoot(state, player = state.game.turn) {
  const cue = cueBall(state.game);
  return state.match.startShot(player, { dx: 1, dy: 0, power: 70, cueX: cue.x, cueY: cue.y });
}

// Vom Client gemeldetes Ergebnis: Erstkontakt und versenkte Kugeln auf dem aktuellen Tischstand.
function outcome(game, firstBall, pocketed = []) {
  const out = new Set(pocketed);
  return { firstBall, pocketed, railBalls: [], scratch: false, board: { balls: game.board.balls.map(ball => ({ id: ball.id, x: ball.x, y: ball.y, out: out.has(ball.id) })) } };
}

// Nächste regelgerechte Zielkugel je Variante, damit die Partie mit festen Ergebnissen endet.
const onTable = game => Object.keys(game.onTable).filter(ball => game.onTable[ball]);
const targets = {
  billiard(game, player) {
    const group = game.groups && game.groups[player], balls = onTable(game).map(Number).filter(ball => ball !== 8);
    const own = balls.filter(ball => !group || (group === 'voll' ? ball < 8 : ball > 8)).sort((a, b) => a - b);
    return own.length ? own[0] : 8;
  },
  'nine-ball': game => onTable(game).map(Number).sort((a, b) => a - b)[0],
  snooker(game) {
    if (game.expected === 'red') return onTable(game).find(ball => ball.startsWith('red-'));
    return game.expected === 'colour' ? 'black' : game.expected;
  },
};
targets.speedball = targets.billiard;

function pool(id) {
  return {
    start: random => start(id, { random }),
    view: (state, player) => state.match.snapshot(state.game, player),
    // Nur die Person am Zug darf stoßen.
    invalid: state => id === 'speedball' ? state.match.startShot('1', { dx: 0, dy: 0, power: 70, cueX: 0, cueY: 0 }) : shoot(state, state.players.find(player => player !== state.game.turn)),
    step(state) {
      const player = state.game.turn, started = shoot(state, player);
      if (started.error) return started;
      const ball = targets[id](state.game, player);
      return state.match.finishShot(player, outcome(state.game, ball, [ball]));
    },
    finished: state => state.game.phase === 'finished',
    finish: state => state.match.resign(state.players[0]),
    resume: (state, player) => state.match.getGame(player),
    maxSteps: 60,
  };
}

module.exports = { setup, start, shoot, outcome, cueBall, pool, grundtest: pool('billiard') };
