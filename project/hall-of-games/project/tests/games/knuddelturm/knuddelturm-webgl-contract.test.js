const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelturm');
const repository = path.resolve(__dirname, '..', '..', '..', '..');

test('lädt den lokalen three.js-Renderer und keine CSS-3D-Flächen', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scene = fs.readFileSync(path.join(root, 'client', 'tower-scene.js'), 'utf8');
  assert.match(html, /app\/vendor\/hog-knuddelturm-three\.js/);
  assert.doesNotMatch(html, /tower-orbit|id="tower"/);
  assert.match(scene, /PCFSoftShadowMap/);
  assert.match(scene, /Raycaster/);
  assert.match(scene, /targetPosition/);
});

test('verwendet die serverseitige Mittelpunktposition statt eines Kanten-Offsets', () => {
  const block = fs.readFileSync(path.join(root, 'app', 'knuddelturm-block.js'), 'utf8');
  assert.match(block, /position:point\(value\.position\)/);
  assert.doesNotMatch(block, /\*\s*60|translate3d/);
});

test('löst Pointer-IDs korrekt auf, verwirft Abbruchgesten und sperrt Animationen', () => {
  const scene = fs.readFileSync(path.join(root, 'client', 'tower-scene.js'), 'utf8');
  const pointer = fs.readFileSync(path.join(root, 'client', 'tower-pointer.js'), 'utf8');
  assert.match(scene, /resolveTowerPointerGesture/); assert.match(scene, /pointercancel/);
  assert.match(scene, /setPointerCapture/); assert.match(scene, /isAnimating\(\)/);
  assert.match(scene, /if \(!gesture\) \{ pullPreview\.restore\(\); return; \}[\s\S]*onPick\(gesture\.blockId\)/);
  assert.match(scene, /onPlace\(gesture\.layer, gesture\.slot\)/);
  assert.match(pointer, /hit\.blockId/); assert.match(pointer, /down\.pointerId !== event\.pointerId/);
});

test('führt Zugfehler in der Handlungsanzeige und wartet mit dem Ergebnis auf die Szene', () => {
  const view = fs.readFileSync(path.join(root, 'app', 'knuddelturm-view.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="selection" role="status"/); assert.match(view, /showError:showError/);
  assert.match(view, /Promise\.resolve\(rendered\)\.then/);
  assert.doesNotMatch(view, /HogVictory\.playForLeader/);
});

test('führt Knuddelturm mit eigenem Katalogmotiv und 64-Pixel-Nicklistenicon', () => {
  const descriptor = fs.readFileSync(path.join(repository, 'project', 'src', 'backend', 'games', 'knuddelturm', 'HogKnuddelturmGame.js'), 'utf8');
  const image = path.join(repository, 'project', 'src', 'client', 'assets', 'game-art', 'knuddelturm-catalog-v2.png');
  const icon = path.join(repository, 'project', 'src', 'client', 'assets', 'nicklist', 'knuddelturm.png');
  const iconData = fs.readFileSync(icon);
  assert.match(descriptor, /catalog:\s*\{\s*id:\s*'knuddelturm',\s*hidden:\s*false/);
  assert.ok(fs.existsSync(image)); assert.equal(iconData.readUInt32BE(16), 64); assert.equal(iconData.readUInt32BE(20), 64);
});
