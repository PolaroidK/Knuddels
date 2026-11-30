const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createElement } = require('../support/client-dom');
const client = path.resolve(__dirname, '../../src/client/app');
function setup() {
  const body = createElement('body'), listeners = {}, drawing = { setTransform() {} };
  const context = { document: { body, createElement(tag) { const node = createElement(tag); if (tag === 'canvas') node.getContext = () => drawing; return node; } }, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener(type, fn) { listeners[type] = fn; }, removeEventListener(type) { delete listeners[type]; } };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(client, 'hog-victory-overlay.js'), 'utf8'), context);
  return { context, body, listeners };
}
test('gemeinsames Finale behält ohne Optionen den vollständigen Bildschirm und Siegertext', () => {
  const { context, body, listeners } = setup(), overlay = context.HogVictoryOverlay.create('Letzte Figur im Ziel');
  assert.equal(body.children.length, 1); assert.equal(body.children[0].children.length, 4);
  assert.match(body.textContent, /GEWONNEN!Letzte Figur im Ziel/);
  assert.deepEqual(JSON.parse(JSON.stringify(overlay.size())), { width: 1280, height: 800 });
  overlay.showTitle(1); assert.equal(body.children[0].children[2].style.opacity, 1);
  overlay.destroy(); assert.equal(body.children.length, 0); assert.equal(listeners.resize, undefined);
});
test('eigene Ergebnisszene erhält nur begrenzte Effekte und keinen zweiten Siegertext', () => {
  const { context, body, listeners } = setup(), scene = createElement('section'); scene.clientWidth = 372; scene.clientHeight = 372; scene.textContent = 'Stern erobert!'; body.appendChild(scene);
  const overlay = context.HogVictoryOverlay.create('Keine Textkopie', { container: scene });
  assert.equal(body.children.length, 1); assert.equal(scene.children.length, 1); assert.equal(scene.children[0].children.length, 2);
  assert.equal(scene.textContent, 'Stern erobert!'); assert.equal(scene.children[0].style.position, 'absolute');
  assert.deepEqual(JSON.parse(JSON.stringify(overlay.size())), { width: 372, height: 372 });
  scene.clientWidth = 600; listeners.resize(); assert.equal(overlay.size().width, 600);
  overlay.showTitle(1); overlay.destroy(); assert.equal(scene.textContent, 'Stern erobert!');
});
test('öffentlicher Siegervertrag reicht die Szenenkonfiguration genau einmal bis zum Effekt weiter', () => {
  const { context } = setup(), scene = createElement('section'); let options, creates = 0;
  context.HogVictoryOverlay.create = (reason, value) => { options = value; creates++; return { size: () => ({ width: 372, height: 372 }) }; };
  context.HogVictoryParticles = { create: () => ({}) }; context.HogVictoryTimeline = { create: () => ({}) };
  context.HogRuntimeActivity = { animation: () => ({ start() {} }) };
  for (const file of ['hog-victory-fireworks.js', 'hog-victory.js']) vm.runInNewContext(fs.readFileSync(path.join(client, file), 'utf8'), context);
  const state = { id: 'halma-finale', phase: 'finished', winner: 'you', notice: 'Gewonnen' };
  context.HogVictory.playForWinner(state, { container: scene }); context.HogVictory.playForWinner(state, { container: scene });
  assert.equal(creates, 1); assert.equal(options.container, scene); assert.equal(options.reason, 'Gewonnen');
});
