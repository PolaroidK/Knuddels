const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../../src/client/assets/chess3d');

test('liefert 64 präzise Feldkoordinaten für das 3D-Schachbrett', function () {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'feld-positionen.json'), 'utf8'));
  assert.equal(Object.keys(data.felder).length, 64);
  assert.deepEqual(data.felder.a1, { x: -3.5, z: 3.5 });
  assert.deepEqual(data.felder.h8, { x: 3.5, z: -3.5 });
});

test('liefert für Brett und alle Figuren echte GLB-Modelle', function () {
  const files = fs.readdirSync(path.join(root, 'glb')).filter(function (file) { return file.endsWith('.glb'); });
  assert.equal(files.length, 14);
  files.forEach(function (file) { assert.equal(fs.readFileSync(path.join(root, 'glb', file)).subarray(0, 4).toString('ascii'), 'glTF'); });
});

test('verwendet die allgemeine Navy-Gold-Brettvorlage als 3D-Oberfläche', function () {
  const asset = path.resolve(__dirname, '../../../src/client/assets/boards/navy-gold-chessboard-v1.png');
  const material = path.resolve(__dirname, '../../../src/client/games/schach/client/brett-material.js');
  assert.ok(fs.statSync(asset).size > 1000000);
  assert.match(fs.readFileSync(material, 'utf8'), /assets\/boards\/navy-gold-chessboard-v1\.png/);
});

test('veredelt den dreidimensionalen Korpus und schaltet die Randkoordinaten frei', function () {
  const frame = path.resolve(__dirname, '../../../src/client/games/schach/client/brett-rahmen.js');
  const coordinates = path.resolve(__dirname, '../../../src/client/games/schach/client/brett-koordinaten.js');
  const start = path.resolve(__dirname, '../../../src/client/games/schach/app/drei-d-start.js');
  assert.match(fs.readFileSync(frame, 'utf8'), /Brettkorpus/);
  assert.match(fs.readFileSync(frame, 'utf8'), /0x2a1007/);
  assert.match(fs.readFileSync(frame, 'utf8'), /MeshPhysicalMaterial/);
  assert.match(fs.readFileSync(coordinates, 'utf8'), /'abcdefgh'/);
  assert.match(fs.readFileSync(coordinates, 'utf8'), /THREE\.Sprite/);
  assert.match(fs.readFileSync(coordinates, 'utf8'), /depthTest:false/);
  assert.match(fs.readFileSync(start, 'utf8'), /classList\.add\('webgl-ready'\)/);
});
