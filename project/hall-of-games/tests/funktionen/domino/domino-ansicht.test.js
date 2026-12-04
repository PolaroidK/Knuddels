// Spieleigene Domino-Ansicht: Kettengeometrie mit querstehenden Doppeln ohne Überlappung.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { seeded } = require('../../hilfen/backend');

function layoutEngine() {
  const context = { window: {} }, src = path.resolve(__dirname, '../../../src');
  for (const file of ['backend/games/domino/domain/DominoTiles.js', 'client/games/domino/app/domino-geometry.js', 'client/games/domino/app/domino-layout.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(src, file), 'utf8'), context, { filename: file });
  }
  const w = context.window;
  return { tiles: w.HogDominoTiles, g: w.HogDominoGeometry, engine: w.HogDominoLayout.create(w.HogDominoTiles, w.HogDominoGeometry) };
}

test('legt zufällige volle Ketten kollisionsfrei mit echten Anschlüssen und beginnt zentriert', () => {
  const { tiles, g, engine } = layoutEngine(), random = seeded(42);
  for (let sample = 0; sample < 20; sample++) {
    const ids = Array.from({ length: 28 }, (_, i) => i).sort(() => random() - 0.5);
    const result = engine.layout(ids.map((tile, id) => ({ id, tile, left: tiles.get(tile).a, right: tiles.get(tile).b }))), slots = result.slots;
    slots.forEach((slot, i) => {
      const a = engine.bounds(slot);
      assert.ok(a.left >= 0 && a.right <= result.width && a.top >= 0 && a.bottom <= result.height);
      for (let j = 0; j < i; j++) assert.equal(engine.intersects(slot, slots[j]), false, `${sample}: ${i}/${j}`);
      if (!i) return;
      const b = engine.bounds(slots[i - 1]), x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      assert.ok((x > 0 && Math.min(Math.abs(a.top - b.bottom), Math.abs(b.top - a.bottom)) === g.gap) || (y > 0 && Math.min(Math.abs(a.left - b.right), Math.abs(b.left - a.right)) === g.gap));
    });
  }
  const model = engine.layout([{ id: 1, tile: 27, left: 6, right: 6 }, { id: 2, tile: 6, left: 6, right: 0 }]);
  const first = engine.bounds(model.slots[0]), last = engine.bounds(model.slots[1]);
  assert.equal((first.left + last.right) / 2, g.worldWidth / 2); assert.equal(last.left - first.right, g.gap);
});
