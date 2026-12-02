// Spieleigene Knuddelturm-Eingabe: Auflösung von Tippen, Ziehen und Ablegen am Turm.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const esbuild = require('esbuild');

const source = path.resolve(__dirname, '../../../src/client/games/knuddelturm/client/tower-pointer.js');
const compiled = { exports: {} };
vm.runInNewContext(esbuild.transformSync(fs.readFileSync(source, 'utf8'), { format: 'cjs' }).code, { module: compiled, exports: compiled.exports });
const resolve = compiled.exports.resolveTowerPointerGesture;

const rules = (overrides = {}) => ({
  canPick: id => id === 'block-1', canPull: id => id === 'block-1', canPlace: () => true,
  pull: (id, dx, dy) => Math.abs(dx) < 18 ? null : { type: 'pull', blockId: id, direction: dx < 0 ? -1 : 1, force: Math.min(1, Math.hypot(dx, dy) / 180) },
  ...overrides,
});
const down = (hit, pointerId = 1) => ({ x: 20, y: 20, pointerId, hit });
const up = (x, y, pointerId = 1) => ({ clientX: x, clientY: y, pointerId });

test('Tippen wählt, Längsziehen zieht mit begrenzter Kraft, Klick legt ab; Abbrüche lösen nichts aus', () => {
  for (const [start, end, options, expected] of [
    [down({ blockId: 'block-1' }), up(22, 21), rules(), { type: 'pick', blockId: 'block-1' }],
    [down({ blockId: 'block-1' }, 7), up(22, 21, 7), rules(), { type: 'pick', blockId: 'block-1' }],
    [down({ blockId: 'block-1' }), up(180, 20), rules(), { type: 'pull', blockId: 'block-1', direction: 1, force: 8 / 9 }],
    [down({ placement: { layer: 12, slot: 2 } }), up(21, 20), rules(), { type: 'place', layer: 12, slot: 2 }],
    [down({ blockId: 'block-1' }), up(100, 20), rules({ canPull: () => false }), null],
    [down(null), up(100, 20), rules(), null],
    [down({ blockId: 'block-1' }, 2), up(100, 20, 1), rules(), null],
    [null, up(100, 20), rules(), null],
  ]) assert.deepEqual(JSON.parse(JSON.stringify(resolve(start, end, options))), expected);
});
