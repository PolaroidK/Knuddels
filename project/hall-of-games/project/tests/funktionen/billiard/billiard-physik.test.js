// Gemeinsame Poolphysik aller Billardvarianten: einzelne Zeitschritte gegen die sichtbare Tischgeometrie.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const shared = path.resolve(__dirname, '../../../src/backend/shared/pool/physics');
const context = { window: {} };
['pool-geometry.js', 'pool-physics-core.js'].forEach(file => vm.runInNewContext(fs.readFileSync(path.join(shared, file), 'utf8'), context, { filename: file }));
const core = context.window.HogPoolPhysicsCore, geo = core.geometry();
const ball = (x, y, vx = 0, vy = 0, id) => ({ id, x, y, vx, vy, wx: 0, wy: 0, wz: 0, out: false });
function step(balls) { let pocketed = false; core.step(balls, type => { pocketed ||= type === 'pocket'; }, core.dt); return pocketed; }

test('folgt bei Kontakt, Bande, Tasche und Platzierung derselben Geometrie wie die sichtbare Tischfläche', () => {
  const cue = ball(.5, .55, 2, 0), object = ball(.55, .55);
  step([cue, object]);
  assert.ok(object.vx > 1 && object.vx > cue.vx, 'Impulsübertrag beim zentralen Kontakt');
  const rail = ball(.033, geo.height / 2, -4, 0); step([rail]);
  assert.ok(rail.vx > 0 && rail.vx < 4 && rail.x >= 0, 'Bande reflektiert mit Energieverlust');
  for (const [label, moving, sinks] of [
    ['Taschenöffnung', ball(geo.width / 2, .01, 0, -4), true],
    ['außerhalb der Öffnung', ball(geo.pockets[1][0] + geo.pockets[1][2] + .003, geo.pockets[1][1], -.1, 0), false],
    ['Taschenbacke', ball(geo.width / 2 + .11, .04, 0, -2), false],
  ]) {
    assert.equal(step([moving]), sinks, label); assert.equal(moving.out, sinks, label);
  }
  assert.deepEqual([...geo.image.felt], [91, 95, 1107, 552]);
  // Überlagerte Kugeln werden getrennt, die Weiße darf nicht auf einer anderen Kugel liegen.
  const stack = [1, 2, 3, 4, 5].map(id => ball(.8, .55, 0, 0, id)); step(stack);
  stack.forEach((first, index) => stack.slice(index + 1).forEach(second => {
    assert.ok(Math.hypot(second.x - first.x, second.y - first.y) >= geo.radius * 2 - .00001);
  }));
  const eight = ball(.8, .55, 0, 0, 8), others = [ball(.4, .55), eight];
  assert.equal(core.legalPlacement(others, eight.x, eight.y), false);
  assert.equal(core.legalPlacement(others, eight.x + geo.radius * 2 + .002, eight.y), true);
});
