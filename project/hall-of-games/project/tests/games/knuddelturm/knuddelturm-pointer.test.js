const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const esbuild = require('esbuild');

const source = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelturm', 'client', 'tower-pointer.js');
const transformed = esbuild.transformSync(fs.readFileSync(source, 'utf8'), { format:'cjs' }).code;
const compiled = { exports:{} };
vm.runInNewContext(transformed, { module:compiled, exports:compiled.exports });
const resolve = compiled.exports.resolveTowerPointerGesture;

function rules() {
  return {
    canPick:id => id === 'block-1', canPull:id => id === 'block-1', canPlace:() => true,
    pull:(id, dx, dy) => Math.abs(dx) < 18 ? null : { type:'pull', blockId:id, direction:dx < 0 ? -1 : 1, force:Math.min(1, Math.hypot(dx, dy) / 180) }
  };
}
const event = (x, y, pointerId = 1) => ({ clientX:x, clientY:y, pointerId });
const down = (hit, pointerId = 1) => ({ x:20, y:20, pointerId, hit });
const gesture = (start, end, options) => JSON.parse(JSON.stringify(resolve(start, end, options)));

test('ein Tap wählt den getroffenen Block über seine ID aus', () => {
  assert.deepEqual(gesture(down({ blockId:'block-1' }), event(22, 21), rules()), { type:'pick', blockId:'block-1' });
});

test('ein Längsdrag des gewählten Blocks wird zum gerichteten Pull mit begrenzter Kraft', () => {
  assert.deepEqual(gesture(down({ blockId:'block-1' }), event(180, 20), rules()), { type:'pull', blockId:'block-1', direction:1, force:8 / 9 });
});

test('ungültiger Pull, Kameradrag, falscher Pointer und Pointercancel lösen keinen Zug aus', () => {
  const r = rules(); r.canPull = () => false;
  assert.equal(resolve(down({ blockId:'block-1' }), event(100, 20), r), null);
  assert.equal(resolve(down(null), event(100, 20), rules()), null);
  assert.equal(resolve(down({ blockId:'block-1' }, 2), event(100, 20, 1), rules()), null);
  assert.equal(resolve(null, event(100, 20), rules()), null);
});

test('Touch-Pointer und Ablage-Klick folgen derselben Pointer-Auflösung', () => {
  assert.deepEqual(gesture(down({ blockId:'block-1' }, 7), event(22, 21, 7), rules()), { type:'pick', blockId:'block-1' });
  assert.deepEqual(gesture(down({ placement:{ layer:12, slot:2 } }), event(21, 20), rules()), { type:'place', layer:12, slot:2 });
});
