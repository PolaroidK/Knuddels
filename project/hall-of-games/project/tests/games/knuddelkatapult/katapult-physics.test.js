const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const directory = path.resolve(__dirname, '../../../src/backend/games/knuddelkatapult/domain');
function runtime() {
  const context = vm.createContext({ HOG: { game: {} } });
  ['KatapultBodies', 'KatapultContacts', 'KatapultSolver', 'KatapultTrajectory', 'KatapultPrecisionLevels', 'KatapultBastionLevels', 'KatapultMasterLevels', 'KatapultLevelCatalog', 'KatapultLevel', 'KatapultMatch'].forEach(name => {
    vm.runInContext(fs.readFileSync(path.join(directory, name + '.js'), 'utf8'), context);
  });
  return context.HOG.game;
}
function settle(game) {
  let ticks = 0;
  while (game.phase === 'flight' && ticks < 5400) { game.step(); ticks++; }
  assert.notEqual(game.phase, 'flight', 'Der Wurf muss innerhalb von 30 simulierten Sekunden ausrollen.');
  return ticks;
}
test('Das Level steht stabil und rettet vor dem ersten Wurf niemanden', () => {
  const api = runtime(), game = api.HogKatapultMatch.create();
  const start = game.world.bodies.map(b => ({ id: b.id, x: b.x, y: b.y, angle: b.angle }));
  for (let tick = 0; tick < 1800; tick++) { game.step(); }
  game.world.bodies.forEach((body, i) => {
    assert.ok(Math.hypot(body.x - start[i].x, body.y - start[i].y) < 4, body.id + ' darf ohne Treffer nicht einstürzen');
    assert.ok(Math.abs(body.angle - start[i].angle) < 0.04, body.id + ' kippt ohne Treffer');
  });
  assert.equal(game.rescued, 0);
  assert.equal(game.phase, 'aim');
});
test('Kollisionen übertragen Impuls und außermittige Treffer erzeugen Rotation', () => {
  const api = runtime(), B = api.HogKatapultBodies;
  const ball = B.create({ id: 'ball', x: 0, y: 0, radius: 21, vx: 700, material: 'bird' });
  const beam = B.create({ id: 'beam', x: 50, y: 28, width: 20, height: 100, material: 'wood' });
  const world = { bodies: [ball, beam], time: 0 };
  for (let tick = 0; tick < 12; tick++) { api.HogKatapultSolver.step(world); }
  assert.ok(beam.vx > 100);
  assert.ok(Math.abs(beam.omega) > 0.1);
});
test('Nur erlaubte Würfe starten; während der Bewegung bleiben Eingaben gesperrt', () => {
  const game = runtime().HogKatapultMatch.create();
  assert.equal(game.launch(NaN, 100), false);
  assert.equal(game.launch(35, 101), false);
  assert.equal(game.launch(0, 80), false);
  assert.equal(game.launch(35, 80), true);
  assert.equal(game.launch(35, 80), false);
  assert.equal(game.used, 1);
  settle(game);
});
test('Drei Fehlwürfe enden genau einmal, Wiederholung erzeugt einen neuen Zustand', () => {
  const game = runtime().HogKatapultMatch.create();
  for (let i = 0; i < 3; i++) { assert.equal(game.launch(70, 15), true); settle(game); }
  assert.equal(game.result, 'lost');
  assert.equal(game.consumeEvents().filter(e => e.type === 'finish').length, 1);
  for (let i = 0; i < 500; i++) { game.step(); }
  assert.equal(game.consumeEvents().length, 0);
  assert.equal(game.launch(30, 100), false);
  const fresh = runtime().HogKatapultMatch.create();
  assert.equal(fresh.used, 0);
  assert.equal(fresh.rescued, 0);
});
test('Aufgabe wartet eine laufende Bewegung ab und beendet danach die Partie', () => {
  const game = runtime().HogKatapultMatch.create();
  game.launch(70, 15); game.resign();
  assert.equal(game.phase, 'flight');
  settle(game);
  assert.equal(game.result, 'resigned');
});
test('Drei echte Würfe lösen das Level durch Kettenreaktionen und melden den Sieg einmal', () => {
  const game = runtime().HogKatapultMatch.create();
  [[70, 15], [70, 15], [35, 100]].forEach(([angle, power]) => {
    assert.equal(game.launch(angle, power), true);
    settle(game);
  });
  assert.equal(game.used, 3);
  assert.equal(game.rescued, 3);
  assert.equal(game.result, 'won');
  const events = game.consumeEvents();
  assert.equal(events.filter(e => e.type === 'rescue').length, 3);
  assert.ok(events.some(e => e.type === 'break'));
  assert.equal(events.filter(e => e.type === 'finish').length, 1);
  assert.ok(game.score >= 3000);
});
test('Gleiche Eingaben erzeugen reproduzierbare physikalische Ergebnisse', () => {
  const api = runtime(), one = api.HogKatapultMatch.create(), two = api.HogKatapultMatch.create();
  one.launch(25, 100); two.launch(25, 100);
  settle(one); settle(two);
  assert.equal(JSON.stringify(one.world.bodies), JSON.stringify(two.world.bodies));
  assert.equal(one.score, two.score);
});
test('Glas zerbirst vollständig und hinterlässt keine drei tragenden Streifen', () => {
  const game = runtime().HogKatapultMatch.create(); game.launch(25, 100); settle(game);
  const breaks = game.consumeEvents().filter(event => event.type === 'break' && event.material === 'glass');
  assert.ok(breaks.length > 0);
  breaks.forEach(event => { assert.ok(event.width > 0 && event.height > 0); assert.ok(Number.isFinite(event.angle)); });
  assert.equal(game.world.bodies.filter(body => body.material === 'glass' && body.fragment).length, 0);
  assert.ok(game.world.bodies.some(body => body.material === 'wood' && body.fragment));
});
