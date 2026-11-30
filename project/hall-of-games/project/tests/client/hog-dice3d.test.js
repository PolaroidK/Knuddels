const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function engine() {
  const images = [], context = { Math, Image: function Image() { images.push(this); }, window: {} };
  const root = path.resolve(__dirname, '..', '..', 'src', 'client', 'app');
  vm.runInNewContext(fs.readFileSync(path.join(root, 'hog-dice3d-math.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'hog-dice3d-assets.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'hog-dice3d-scene.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'hog-dice3d.js'), 'utf8'), context);
  return { api: context.window.HogDice3D, images };
}

test('modelliert sechs eindeutige, gegenüberliegende Würfelflächen', () => {
  const faces = engine().api._internals.FACES;
  assert.deepEqual(Array.from(faces, (face) => face.v).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);
  assert.equal(faces[0].v + faces[1].v, 7);
  assert.equal(faces[2].v + faces[3].v, 7);
  assert.equal(faces[4].v + faces[5].v, 7);
});

test('lädt nur die vom Spiel angeforderte Farbserie', () => {
  const item = engine();
  item.api.config({ basePath: 'dice/' }); item.api.preload(['white']);
  assert.equal(item.images.length, 6);
  assert.ok(item.images.every((image) => /^dice\/hog-classic-3d-white-[1-6]\.png$/.test(image.src)));
});
