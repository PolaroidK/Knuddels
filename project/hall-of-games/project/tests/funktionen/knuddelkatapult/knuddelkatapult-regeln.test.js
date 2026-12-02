// Spieleigene Katapultregeln: Wurfgrenzen, Sperren während des Flugs, Levelende sowie Stoß- und Flugbahnmodell.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, settle } = require('../../hilfen/spiele/knuddelkatapult.fixture');

test('startet nur erlaubte Würfe, sperrt während des Flugs und beendet ein Level genau einmal', () => {
  const { api } = setup(), game = api.HogKatapultMatch.create();
  for (const [angle, power] of [[NaN, 100], [35, 101], [0, 80], [71, 80], [35, 14]]) assert.equal(game.launch(angle, power), false, `${angle}/${power}`);
  assert.equal(game.launch(35, 30), true); assert.equal(game.launch(35, 30), false); assert.equal(game.used, 1);
  settle(game); game.launch(35, 30); settle(game); game.launch(35, 30); settle(game);
  assert.equal(game.result, 'lost'); assert.equal(game.consumeEvents().filter(event => event.type === 'finish').length, 1);
  assert.equal(game.launch(30, 100), false);

  const resigned = api.HogKatapultMatch.create(); resigned.launch(35, 30); resigned.resign();
  assert.equal(resigned.phase, 'flight', 'Aufgabe wartet die laufende Bewegung ab.');
  assert.equal(settle(resigned).result, 'resigned');
  const won = api.HogKatapultMatch.create();
  for (const angle of [25, 35, 45]) { won.launch(angle, 100); settle(won); }
  assert.deepEqual([won.result, won.rescued, won.score], ['won', 3, 3000]);
});

test('überträgt Impuls mit Rotation und zeigt die Vorschau exakt auf dem Flug des Physikkerns bis zum ersten Hindernis', () => {
  const api = setup({ physics: true }).api, B = api.HogKatapultBodies;
  const ball = B.create({ id: 'ball', x: 0, y: 0, radius: 21, vx: 700, material: 'bird' }), beam = B.create({ id: 'beam', x: 50, y: 28, width: 20, height: 100, material: 'wood' });
  const world = { bodies: [ball, beam], time: 0 };
  for (let tick = 0; tick < 12; tick++) api.HogKatapultSolver.step(world);
  assert.ok(beam.vx > 100 && Math.abs(beam.omega) > .1);

  const radians = 35 * Math.PI / 180, points = api.HogKatapultTrajectory.trace(35, 100, []);
  const shot = B.create({ id: 'shot', material: 'bird', radius: 21, x: B.sling.x, y: B.sling.y, vx: Math.cos(radians) * 850, vy: -Math.sin(radians) * 850 }), flight = { time: 0, bodies: [shot] };
  assert.ok(points.length > 15);
  for (const point of points) {
    for (let tick = 0; tick < 8; tick++) api.HogKatapultSolver.step(flight);
    assert.ok(Math.abs(point.x - shot.x) < 1e-9 && Math.abs(point.y - shot.y) < 1e-9);
  }
  const wall = B.create({ id: 'wall', material: 'stone', x: 440, y: 300, width: 20, height: 600, fixed: true }), before = JSON.stringify(wall);
  assert.ok(api.HogKatapultTrajectory.trace(22, 100, [wall]).at(-1).x < 416); assert.equal(JSON.stringify(wall), before);
});
