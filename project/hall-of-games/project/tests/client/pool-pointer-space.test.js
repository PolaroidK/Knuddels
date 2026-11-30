const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = { getComputedStyle: node => ({ transform: node.transform }) }; context.window = context;
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/pool/pool-pointer-space.js'), 'utf8'), context);
const geometry = { image: { width: 1000, height: 600, felt: [100, 50, 900, 550], scale: 2 } };

function verify(transform, ancestor, rect, event) {
  const root = { clientWidth: 500, clientHeight: 300, transform,
    parentElement: ancestor ? { transform: ancestor, parentElement: null } : null,
    getBoundingClientRect: () => rect };
  const point = context.HogPoolPointerSpace.point(root, event, geometry);
  assert.ok(Math.abs(point.x - 600) < 1e-8, String(point.x));
  assert.ok(Math.abs(point.y - 700) < 1e-8, String(point.y));
}

test('trifft dieselbe Tischposition ohne Drehung und beim bisherigen gedrehten Einzeltisch', () => {
  verify('none', null, { left: 10, top: 20, width: 500, height: 300 }, { clientX: 210, clientY: 120 });
  verify('matrix(0,1,-1,0,0,0)', null, { left: 100, top: 50, width: 300, height: 500 }, { clientX: 300, clientY: 250 });
});

test('berücksichtigt die gedrehte Gesamtansicht statt nur die Transformation des Tisches', () => {
  verify('none', 'matrix(0,1,-1,0,-422,-195)', { left: 100, top: 50, width: 300, height: 500 }, { clientX: 300, clientY: 250 });
  verify('matrix(0,1,-1,0,0,0)', 'matrix(0,1,-1,0,0,0)', { left: 110, top: 70, width: 500, height: 300 }, { clientX: 410, clientY: 270 });
});

test('behält Zielkoordinaten unter zusätzlicher Skalierung und 3D-Matrixdarstellung', () => {
  verify('matrix(0,1,-1,0,0,0)', 'matrix(2,0,0,2,0,0)', { left: 500, top: 200, width: 600, height: 1000 }, { clientX: 900, clientY: 600 });
  verify('none', 'matrix3d(0,1,0,0,-1,0,0,0,0,0,1,0,0,0,0,1)', { left: 100, top: 50, width: 300, height: 500 }, { clientX: 300, clientY: 250 });
});
