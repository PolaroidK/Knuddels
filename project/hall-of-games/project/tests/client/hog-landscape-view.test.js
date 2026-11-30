const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.resolve(__dirname, '../../src/client/app/hog-landscape-view.js'), 'utf8');

function view(width = 390, height = 844) {
  const handlers = {}, changes = [], properties = {}, attributes = {}, buttonEvents = {};
  const root = { dataset: {}, classList: { add() {} }, style: { setProperty: (key, value) => { properties[key] = value; } } };
  const button = { addEventListener: (name, fn) => { buttonEvents[name] = fn; }, setAttribute: (key, value) => { attributes[key] = value; } };
  const window = { innerWidth: width, innerHeight: height, addEventListener: (name, fn) => { handlers[name] = fn; }, dispatchEvent: event => changes.push(event.type) };
  const context = vm.createContext({ window, Event: class { constructor(type) { this.type = type; } } });
  vm.runInContext(source, context);
  return { api: window.HogLandscapeView.attach({ element: root, toggle: button }), root, button, attributes, properties, changes,
    toggle: () => buttonEvents.click(), resize: (width, height) => { window.innerWidth = width; window.innerHeight = height; handlers.resize(); } };
}

test('Handy startet gedreht mit vertauschten Nutzmaßen; physisches Querformat braucht keine Drehung', () => {
  const value = view();
  assert.equal(value.root.dataset.hogRotated, 'true'); assert.equal(value.root.dataset.hogCompact, 'true');
  assert.equal(value.properties['--hog-layout-width'], '844px'); assert.equal(value.properties['--hog-layout-height'], '390px');
  assert.equal(value.attributes['aria-label'], 'Hochansicht anzeigen'); assert.equal(value.button.hidden, false);
  value.resize(844, 390);
  assert.equal(value.root.dataset.hogRotated, 'false'); assert.equal(value.root.dataset.hogCompact, 'true');
  assert.equal(value.button.hidden, true); assert.deepEqual(value.changes, ['hog:landscape-change']);
});

test('Freiwillige Hochansicht bleibt bei Größenwechsel erhalten; Desktop wird nicht gedreht', () => {
  const value = view(); value.toggle();
  assert.equal(value.root.dataset.hogRotated, 'false'); assert.equal(value.root.dataset.hogCompact, 'false');
  assert.equal(value.attributes['aria-label'], 'Queransicht anzeigen');
  value.resize(400, 850); assert.equal(value.root.dataset.hogRotated, 'false');
  const desktop = view(1280, 800);
  assert.equal(desktop.root.dataset.hogRotated, 'false'); assert.equal(desktop.root.dataset.hogCompact, 'false');
  assert.equal(desktop.button.hidden, true);
});

test('Zeiger trifft denselben Weltpunkt in gedrehter und ungedrehter Ansicht ohne Achsenverzerrung', () => {
  const value = view(), dimensions = { width: 1200, height: 600 };
  const rotated = value.api.point({ getBoundingClientRect: () => ({ left: 20, top: 90, right: 320, width: 300, height: 600 }) },
    { clientX: 127.5, clientY: 182.5 }, dimensions);
  assert.ok(Math.abs(rotated.x - 185) < 1e-9); assert.ok(Math.abs(rotated.y - 385) < 1e-9);
  value.resize(844, 390);
  const normal = value.api.point({ getBoundingClientRect: () => ({ left: 90, top: 60, right: 750, width: 660, height: 330 }) },
    { clientX: 191.75, clientY: 271.75 }, dimensions);
  assert.ok(Math.abs(normal.x - 185) < 1e-9); assert.ok(Math.abs(normal.y - 385) < 1e-9);
});
