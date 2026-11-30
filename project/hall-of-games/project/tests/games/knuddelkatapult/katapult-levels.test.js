const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function runtime() {
  const context = vm.createContext({ HOG: { game: {} } });
  for (const name of ['Bodies', 'Contacts', 'Solver', 'PrecisionLevels', 'BastionLevels', 'MasterLevels', 'LevelCatalog', 'Level', 'Match']) {
    const file = path.resolve(__dirname, '../../../src/backend/games/knuddelkatapult/domain/Katapult' + name + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), context);
  }
  return context.HOG.game;
}
const api = runtime(), levels = api.HogKatapultLevelCatalog.list();
const solutions = {
  'lantern-garden': [[25, 100], [35, 100]],
  'glass-bridge': [[25, 100]],
  'twin-forts': [[25, 100], [35, 100], [15, 100]],
  'sky-tower': [[25, 100]],
  'stone-arch': [[35, 100]],
  'crown-castle': [[25, 100]],
  'shard-court': [[22, 100]],
  'stepping-stones': [[40, 100]],
  'shelter-wall': [[34, 100]],
  'glass-organ': [[34, 100]],
  'far-shores': [[34, 100], [10, 100]],
  'twin-summits': [[28, 100]],
  'stone-watch': [[49, 100]],
  'double-arch': [[52, 100], [40, 100]],
  'narrow-gate': [[46, 100]],
  'three-islands': [[16, 100], [46, 100], [49, 100]],
  'glass-cathedral': [[49, 100]],
  'heavy-crowns': [[31, 100], [40, 100]],
  'hidden-courtyard': [[52, 100]],
  'needle-peaks': [[34, 100]],
  'stone-labyrinth': [[46, 100], [64, 100], [43, 100]],
  'crown-and-cellar': [[49, 100]],
  'last-bastions': [[52, 100], [31, 100]],
  'royal-rescue': [[55, 100], [46, 100], [52, 90], [34, 100]]
};
test('24 verschiedene unveränderliche Level liefern eindeutige Ziele und Budgets in vier Abschnitten', () => {
  assert.equal(levels.length, 24); assert.equal(new Set(levels.map(level => level.id)).size, 24);
  assert.deepEqual(Array.from(new Set(levels.map(level => level.chapter))), ['Einstieg', 'Flugkunst', 'Befestigungen', 'Meisterstücke']);
  const shapes = levels.map(level => {
    const definition = api.HogKatapultLevelCatalog.get(level.id), world = api.HogKatapultLevel.layout(level.id);
    assert.ok(Object.isFrozen(definition) && Object.isFrozen(definition.pieces));
    assert.equal(world.bodies.filter(body => body.material === 'target').length, level.targets);
    assert.equal(new Set(world.bodies.map(body => body.id)).size, world.bodies.length);
    assert.ok(level.throws <= api.HogKatapultLevel.colours.length);
    world.bodies.filter(body => body.id !== 'ground').forEach(body => {
      const halfWidth = body.radius || body.width / 2, halfHeight = body.radius || body.height / 2;
      assert.ok(body.x - halfWidth > 0 && body.x + halfWidth < 1200);
      assert.ok(body.y - halfHeight >= 0 && body.y + halfHeight <= 480);
    });
    return JSON.stringify(definition.pieces.map(piece => [piece[0], piece[3], piece[4]]));
  });
  assert.equal(new Set(shapes).size, 24, 'Die Aufgaben dürfen nicht nur verschobene Kopien sein.');
  assert.throws(() => api.HogKatapultMatch.create('unknown'), /Unbekanntes/);
});
for (const level of levels) {
  test(level.title + ' bleibt ohne Wurf stabil', () => {
    const layout = api.HogKatapultLevel.layout(level.id);
    const game = api.HogKatapultMatch.create(level.id), before = game.world.bodies.map(body => ({ x: body.x, y: body.y }));
    game.world.bodies.forEach((body, i) => {
      assert.ok(Math.hypot(body.x - layout.bodies[i].x, body.y - layout.bodies[i].y) < 4, body.id + ' fällt bereits beim Aufbau');
    });
    for (let tick = 0; tick < 1800; tick++) { game.step(); }
    game.world.bodies.forEach((body, i) => {
      assert.equal(body.removed, false);
      assert.ok(Math.hypot(body.x - before[i].x, body.y - before[i].y) < 4, body.id + ' bewegt sich ohne Treffer');
    });
    assert.equal(game.rescued, 0); assert.equal(game.phase, 'aim');
  });
  test(level.title + ' ist innerhalb seines Wurfvorrats physikalisch lösbar', () => {
    const game = api.HogKatapultMatch.create(level.id);
    for (const [angle, power] of solutions[level.id]) {
      assert.equal(game.launch(angle, power), true);
      let ticks = 0;
      while (game.phase === 'flight' && ticks++ < 5400) { game.step(); }
      assert.notEqual(game.phase, 'flight');
    }
    assert.equal(game.result, 'won'); assert.equal(game.rescued, level.targets);
    assert.ok(game.used <= level.throws);
    const events = game.consumeEvents();
    assert.equal(events.filter(event => event.type === 'rescue').length, level.targets);
    assert.equal(events.filter(event => event.type === 'finish').length, 1);
    assert.equal(game.launch(25, 100), false);
  });
}
test('Vier-Wurf-Level begrenzen Eingaben, verlieren nach vier Fehlwürfen und starten sauber neu', () => {
  const game = api.HogKatapultMatch.create('stone-arch');
  for (let shot = 0; shot < 4; shot++) {
    assert.equal(game.launch(70, 15), true);
    assert.equal(game.world.bodies.find(body => body.id === 'shot-' + shot).colour, api.HogKatapultLevel.colours[shot]);
    let ticks = 0; while (game.phase === 'flight' && ticks++ < 5400) { game.step(); }
  }
  assert.equal(game.used, 4); assert.equal(game.result, 'lost'); assert.equal(game.launch(25, 100), false);
  const next = api.HogKatapultMatch.create('crown-castle');
  assert.equal(next.used, 0); assert.equal(next.rescued, 0); assert.equal(next.level.targets, 5);
});

test('Verankerte Mauern bleiben bei direkten Treffern unzerstört an ihrem Platz', () => {
  const game = api.HogKatapultMatch.create('stone-watch');
  const wall = game.world.bodies.find(body => body.fixed && body.id !== 'ground');
  const before = { x: wall.x, y: wall.y, health: wall.health };
  game.launch(25, 100);
  let ticks = 0; while (game.phase === 'flight' && ticks++ < 5400) { game.step(); }
  assert.equal(wall.x, before.x); assert.equal(wall.y, before.y);
  assert.equal(wall.health, before.health); assert.equal(wall.removed, false);
  assert.equal(game.rescued, 0);
});

test('Die letzten zwölf Level lassen sich nicht durch wiederholte Standardwürfe überspringen', () => {
  for (const level of levels.filter(level => level.number >= 13)) {
    for (const angle of [25, 35]) {
      const game = api.HogKatapultMatch.create(level.id);
      for (let shot = 0; shot < level.throws; shot++) {
        assert.equal(game.launch(angle, 100), true);
        let ticks = 0; while (game.phase === 'flight' && ticks++ < 5400) { game.step(); }
      }
      assert.equal(game.result, 'lost', level.title + ' ist mit ' + angle + '° zu leicht');
    }
  }
});
