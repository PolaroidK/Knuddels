// Spieleigene Knuddelturm-Regeln: Turmaufbau, Zugfolge, erlaubte Klötze, Kontaktflächen und Einsturz.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, start } = require('../../hilfen/spiele/knuddelturm.fixture');
const { plain } = require('../../hilfen/backend');

test('baut einen Turm aus 36 Klötzen und überträgt die reservierten Spielerfarben', () => {
  const { match, game } = start(undefined, [{ id: '1', nick: 'Alex', colour: 'purple' }, { id: '2', nick: 'Momo', colour: 'turquoise', computer: true }]);
  assert.deepEqual([game.blocks.length, game.phase, game.turn], [36, 'select', '1']);
  assert.deepEqual(plain(match.snapshot(game, '1').players.map(entry => entry.colour)), ['purple', 'turquoise']);
});

test('erzwingt Auswahl, Zugkraft und frei gewählte Ablage in dieser Reihenfolge', () => {
  const { match, game } = start();
  assert.match(match.pull('1', 1, .5).error, /Wähle zuerst/); assert.ok(match.select('1', 'tower-1-0').game);
  assert.match(match.pull('1', 1, .1).error, /Zugkraft/); assert.ok(match.pull('1', 1, .5).game);
  assert.deepEqual([game.phase, game.blocks.length], ['holding', 35]);
  const { held } = match.snapshot(game, '1'), right = held.placementOptions.find(option => option.slot === 2);
  assert.deepEqual([right.layer, right.orientation], [12, 'x']); assert.match(match.place('1', 11, 1).error, /nicht frei/);
  assert.ok(match.place('1', right.layer, right.slot).game);
  assert.deepEqual([game.blocks.length, game.phase, game.turn], [36, 'select', '2']);
  const placed = game.blocks.find(block => block.id === held.id);
  assert.deepEqual(plain(placed.position), plain(right.position)); assert.equal(placed.slot, 2);
});

test('verbietet den obersten Klotz und Züge außerhalb des eigenen Zugs; die Auswahl sehen beide', () => {
  const { match, game } = start();
  assert.match(match.select('2', 'tower-1-0').error, /nicht am Zug/); assert.match(match.select('1', 'tower-11-0').error, /darf nicht/);
  assert.ok(match.select('1', 'tower-1-0').game);
  const active = match.snapshot(game, '1'), observer = match.snapshot(game, '2');
  assert.deepEqual([active.selectedId, observer.selectedId], ['tower-1-0', 'tower-1-0']);
  assert.deepEqual([active.canPull, observer.canPull, active.canPlace, observer.canPlace], [true, false, false, false]);
});

test('eine Lücke trägt nicht: einzelne Kontaktflächen statt Bounding-Box', () => {
  const { geometry, physics } = setup(), blocks = geometry.tower(3).filter(block => !(block.layer === 0 && block.slot === 1));
  const contact = physics.evaluate(blocks, { tilt: { x: 0, z: 0 } });
  assert.equal(contact.stable, false); assert.ok(contact.margin < 0);
  assert.equal(physics.settle(blocks, { tilt: { x: 0, z: 0 }, angularVelocity: { x: 0, z: 0 } }, { x: 0, z: 0 }).stable, false);
});

test('ohne mittlere Auflage stürzt der Turm ein und die andere Person gewinnt', () => {
  const { match, game } = start();
  assert.ok(match.select('1', 'tower-0-1').game);
  assert.equal(match.pull('1', 1, .8).finished, true);
  assert.deepEqual([game.phase, game.winner, game.collapsed], ['finished', '2', true]);
  assert.ok(Math.abs(game.fall.x) + Math.abs(game.fall.z) > 0);
});
