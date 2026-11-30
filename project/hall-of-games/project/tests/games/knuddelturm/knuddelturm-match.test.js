const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function context() {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend'), value = { HOG:{ game:{}, core:{} }, Math };
  ['core/HogPlayerColours.js', 'games/knuddelturm/domain/TowerGeometry.js', 'games/knuddelturm/domain/TowerPhysics.js', 'games/knuddelturm/domain/KnuddelturmMatch.js', 'games/knuddelturm/domain/TowerComputer.js'].forEach((file) => vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), value, { filename:file }));
  return value;
}
function match() { const value = context(), geometry = value.HOG.game.towerGeometry, physics = value.HOG.game.createTowerPhysics(geometry); return { tower:value.HOG.game.createKnuddelturmMatch(geometry, physics), geometry, physics, computer:value.HOG.game.createTowerComputer(physics) }; }
function game(tower) { return tower.start([{ id:'1', nick:'Alex' }, { id:'2', nick:'Momo' }]).game; }

test('baut einen vollständigen serverautoritativen Turm für zwei Spieler', () => {
  const { tower } = match(), current = game(tower);
  assert.equal(current.blocks.length, 36); assert.equal(current.phase, 'select'); assert.equal(current.turn, '1');
});

test('überträgt die reservierten Spielerfarben an die Turmszene', () => {
  const { tower } = match(), current = tower.start([{ id:'1', nick:'Alex', colour:'purple' }, { id:'2', nick:'Momo', colour:'turquoise', computer:true }]).game;
  const colours = tower.snapshot(current, '1').players.map((entry) => entry.colour);
  assert.deepEqual(colours, ['purple', 'turquoise']);
});

test('erhält einzelne Kontaktflächen: eine Lücke ist keine tragende Bounding-Box', () => {
  const { geometry, physics } = match(), blocks = geometry.tower(3).filter((block) => !(block.layer === 0 && block.slot === 1)), contact = physics.evaluate(blocks, { tilt:{ x:0, z:0 } });
  assert.equal(contact.stable, false); assert.ok(contact.margin < 0, 'Die mittige Lücke muss instabil sein.');
  assert.equal(physics.settle(blocks, { tilt:{ x:0, z:0 }, angularVelocity:{ x:0, z:0 } }, { x:0, z:0 }).stable, false);
});

test('erzwingt Auswahl, Richtung, Kraft und frei gewählte Ablage in dieser Reihenfolge', () => {
  const { tower } = match(), current = game(tower);
  assert.match(tower.pull('1', 1, .5).error, /Wähle zuerst/); assert.ok(tower.select('1', 'tower-1-0').game); assert.match(tower.pull('1', 1, .1).error, /Zugkraft/);
  assert.ok(tower.pull('1', 1, .5).game); assert.equal(current.phase, 'holding'); assert.equal(current.blocks.length, 35);
  const held = tower.snapshot(current, '1').held, right = held.placementOptions.filter((option) => option.slot === 2)[0];
  assert.equal(right.layer, 12); assert.equal(right.orientation, 'x'); assert.match(tower.place('1', 11, 1).error, /nicht frei/);
  assert.ok(tower.place('1', right.layer, right.slot).game); assert.equal(current.blocks.length, 36); assert.equal(current.phase, 'select'); assert.equal(current.turn, '2');
  const placed = current.blocks.find((block) => block.id === held.id); assert.deepEqual(placed.position, right.position); assert.equal(placed.slot, 2);
});

test('lässt weder den obersten noch einen fremden Klotz herausziehen', () => {
  const { tower } = match(); game(tower);
  assert.match(tower.select('2', 'tower-1-0').error, /nicht am Zug/); assert.match(tower.select('1', 'tower-11-0').error, /darf nicht/);
});

test('zeigt die Auswahl beiden Teilnehmern, gibt Zugrechte aber nur dem aktiven Spieler', () => {
  const { tower } = match(), current = game(tower);
  assert.ok(tower.select('1', 'tower-1-0').game);
  const active = tower.snapshot(current, '1'), observer = tower.snapshot(current, '2');
  assert.equal(active.selectedId, 'tower-1-0'); assert.equal(observer.selectedId, 'tower-1-0');
  assert.equal(active.canPull, true); assert.equal(observer.canPull, false);
  assert.equal(active.canPlace, false); assert.equal(observer.canPlace, false);
  assert.deepEqual(active.legalBlockIds, []); assert.deepEqual(observer.legalBlockIds, []);
});

test('entscheidet einen realen Einsturz anhand der fehlenden mittleren Auflagefläche', () => {
  const { tower } = match(), current = game(tower);
  assert.ok(tower.select('1', 'tower-0-1').game); const result = tower.pull('1', 1, .8);
  assert.equal(result.finished, true); assert.equal(current.phase, 'finished'); assert.equal(current.winner, '2'); assert.equal(current.collapsed, true); assert.ok(Math.abs(current.fall.x) + Math.abs(current.fall.z) > 0);
});

test('die KI wählt einen kontaktstabilen Zug mit Kraft und Ablage selbst', () => {
  const { tower, computer } = match(), current = game(tower), move = computer.choose(current, 'hard');
  assert.ok(move); assert.ok(move.force >= .2); assert.ok(Number.isInteger(move.layer)); assert.ok(Number.isInteger(move.slot));
  assert.ok(tower.select('1', move.blockId).game); assert.ok(tower.pull('1', move.direction, move.force).game); assert.ok(tower.place('1', move.layer, move.slot).game);
});
