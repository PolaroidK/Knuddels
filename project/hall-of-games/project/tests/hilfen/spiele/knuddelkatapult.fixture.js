// Fixture Knuddelkatapult: Levelmatch, Fortschrittsspeicher und Wurfprüfung mit fester Auflösung statt Physik.
// Der ersetzte Solver lässt die Zeit im echten Takt laufen; ein Wurf ab Kraft 50 befreit genau ein Ziel,
// schwächere Würfe treffen nichts. Wurfprüfung, Zeitabgleich und Speicher bleiben die echten Module.
const { loadBackend } = require('../backend');

const DOMAIN = ['Bodies', 'Contacts', 'Solver', 'Trajectory', 'PrecisionLevels', 'BastionLevels', 'MasterLevels', 'LevelCatalog', 'Level', 'Match', 'ProgressState']
  .map(name => 'games/knuddelkatapult/domain/Katapult' + name + '.js');
const SERVER = ['KatapultProgressStore', 'KatapultVerification', 'KatapultProgressController'].map(name => 'games/knuddelkatapult/' + name + '.js');
const STRONG = 50;

function fixedSolver(api) {
  const dt = api.HogKatapultBodies.dt;
  api.HogKatapultSolver.step = (world, impact) => {
    world.time += dt;
    if (world.sleeping) return;
    for (const shot of world.bodies.filter(body => body.material === 'bird' && !body.resolved)) {
      shot.resolved = true;
      const target = world.bodies.find(body => body.material === 'target' && !body.removed);
      if (impact && target && Math.hypot(shot.vx, shot.vy) >= STRONG * api.HogKatapultBodies.launchSpeed) impact(target, shot, 1e9);
    }
    world.bodies.forEach(body => { body.vx = 0; body.vy = 0; body.omega = 0; });
    world.quiet = (world.quiet || 0) + dt;
    if (world.quiet > 0.6) world.sleeping = true;
  };
}

// physics: true lädt den echten Physikkern, sonst gilt die feste Auflösung.
function setup({ physics = false, ...options } = {}) {
  const tasks = [], messages = [];
  const views = { owns: (user, owner, session) => session === user.session };
  const sendSessionEvent = (session, type, data) => { messages.push({ session, data: JSON.parse(JSON.stringify(data)) }); };
  const { HOG } = loadBackend([...DOMAIN, ...SERVER], options);
  Object.assign(HOG.core, { viewSessions: views, sendSessionEvent });
  if (!physics) fixedSolver(HOG.game);
  const api = HOG.game, store = api.createKatapultProgressStore();
  const controller = () => api.createKatapultProgressController(store, api.createKatapultVerification(callback => tasks.push(callback)));
  const flush = () => { let calls = 0; while (tasks.length) { if (++calls > 1000) throw new Error('Prüfung endet nicht.'); tasks.shift()(); } return calls; };
  return { HOG, api, store, controller, flush, messages, tasks };
}

function settle(game) {
  for (let ticks = 0; game.phase === 'flight' && ticks < 5400; ticks++) game.step();
  return game;
}

// Persönlicher Knuddels-Speicher einer Person mit eigener Sitzung.
function person(id) {
  const objects = {}, persistence = { getObject: (key, fallback) => objects[key] ? JSON.parse(JSON.stringify(objects[key])) : fallback,
    setObject: (key, value) => { objects[key] = JSON.parse(JSON.stringify(value)); } };
  return { session: {}, getUserId: () => id, getPersistence: () => persistence, objects };
}

// Wurffolge wie vom Client gemeldet: [Winkel, Kraft, Tick, Weltzeit] je Wurf.
function proof(api, { id = 'win-1', levelId = 'lantern-garden', shots = [[25, 100], [35, 100], [45, 100]], wait = 0 } = {}) {
  const game = api.HogKatapultMatch.create(levelId), list = [];
  for (const [angle, power] of shots) {
    for (let tick = 0; tick < wait; tick++) game.step();
    list.push([angle, power, game.ticks, game.world.time]); game.launch(angle, power); settle(game);
  }
  return { id, levelId, shots: list, score: game.score, result: game.result };
}

const grundtest = {
  start(random) {
    const fixture = setup({ random });
    return { ...fixture, game: fixture.api.HogKatapultMatch.create('lantern-garden'), players: ['solo'] };
  },
  view: state => ({ level: state.game.level.id, phase: state.game.phase, used: state.game.used, rescued: state.game.rescued, score: state.game.score, result: state.game.result }),
  invalid: state => state.game.launch(0, 80) ? {} : { error: 'Ungültiger Wurf.' },
  step: state => state.game.launch(35, 80) ? (settle(state.game), {}) : { error: 'Wurf nicht möglich.' },
  finished: state => state.game.phase === 'finished',
  finish: state => settle(state.game).resign(),
  // Die Partie läuft im Client; wiederaufgenommen wird sie aus demselben Matchzustand.
  resume: state => state.game,
  maxSteps: 5,
};

module.exports = { setup, settle, person, proof, STRONG, grundtest };
