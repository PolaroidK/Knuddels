const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/pool/pool-aim-geometry.js'), 'utf8'), context);
const trace = context.window.HogPoolAimGeometry.trace, geometry = { radius: .03, width: 2.5, height: 1.25 };
const cue = { id: 'cue', x: .4, y: .6 };

test('findet die nächste getroffene Kugel unabhängig von der Reihenfolge und ignoriert versenkte Kugeln', () => {
  const far = { id: 2, x: 1.5, y: .6 }, near = { id: 1, x: 1, y: .6 };
  const preview = trace(cue, { x: 2, y: .6 }, [cue, far, { id: 3, x: .7, y: .6, out: true }, near], geometry);
  assert.equal(preview.target, near);
  assert.ok(Math.abs(preview.contact.x - .94) < 1e-9);
  assert.ok(Math.abs(Math.hypot(preview.contact.x - near.x, preview.contact.y - near.y) - .06) < 1e-9);
  assert.equal(preview.cueEnd, undefined, 'Ein zentraler Stoß hat keine tangentiale Restlinie');
  const almost = trace(cue, { x: 2, y: .601 }, [cue, near], geometry);
  assert.equal(almost.cueEnd, undefined, 'Ein einzelner Zeigerpixel soll keinen langen Restzweig erzeugen');
});

test('zeigt beim Schnitt die Kollisionsnormale und die rechtwinklige Restbewegung der Weißen', () => {
  const target = { id: 'red-1', x: 1, y: .63 }, preview = trace(cue, { x: 2, y: .6 }, [cue, target], geometry);
  const nx = preview.objectEnd.x - target.x, ny = preview.objectEnd.y - target.y;
  const tx = preview.cueEnd.x - preview.contact.x, ty = preview.cueEnd.y - preview.contact.y;
  assert.ok(Math.abs(nx * ty - ny * tx) > .001);
  assert.ok(Math.abs(nx * tx + ny * ty) < 1e-9);
  assert.ok(ny > 0 && ty < 0);
});

test('begrenzt freie Ziellinien und Richtungszweige an der Bande und an der nächsten Kugel', () => {
  const free = trace(cue, { x: .4, y: 2 }, [cue], geometry);
  assert.equal(free.target, null); assert.ok(Math.abs(free.contact.y - 1.22) < 1e-9);
  const target = { id: 1, x: 1, y: .6 }, block = { id: 2, x: 1.2, y: .6 };
  const hit = trace(cue, { x: 2, y: .6 }, [cue, target, block], geometry);
  assert.ok(Math.abs(hit.objectEnd.x - 1.14) < 1e-9);
  assert.equal(trace(null, {}, [], geometry), null);
  assert.equal(trace(cue, cue, [cue], geometry), null);
});
