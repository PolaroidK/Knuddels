const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
test('Glas erzeugt kleine unterschiedliche Scherben, begrenzt ihre Flugbahn und entfernt sie danach', () => {
  const pieces = [];
  const context = vm.createContext({ window: {}, HogKatapultBodies: { width: 1200, ground: 480 },
    document: { createElement: () => ({ style: { setProperty(key, value) { this[key] = value; } },
      addEventListener(type, handler) { this[type] = handler; }, remove() { this.removed = true; }
    }) } });
  const file = path.resolve(__dirname, '../../../src/client/games/knuddelkatapult/app/katapult-glass-shatter.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), context);
  context.window.HogKatapultGlassShatter.render({ appendChild: node => pieces.push(node) }, {
    x: 730, y: 430, width: 22, height: 100, angle: 0.1, vx: 500, vy: 100, omega: 2
  });
  assert.ok(pieces.length >= 8 && pieces.length <= 28);
  assert.ok(new Set(pieces.map(piece => piece.style.clipPath)).size >= 3);
  for (const piece of pieces) {
    assert.ok(parseFloat(piece.style.width) <= 15); assert.ok(parseFloat(piece.style.height) <= 18);
    const finalY = Number(piece.style['--glass-4'].match(/,([^p]+)px/)[1]);
    assert.ok(parseFloat(piece.style.top) + finalY + parseFloat(piece.style.height) <= 480.01);
    piece.animationend({ currentTarget: piece }); assert.equal(piece.removed, true);
  }
});
