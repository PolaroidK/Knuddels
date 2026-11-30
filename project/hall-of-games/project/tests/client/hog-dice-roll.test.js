const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'hog-dice-roll.js'), 'utf8');

function fixture(colors, classNames, supportsRest, sourceIndices, validObserverTarget, hasNodeType, withLanding) {
  const records = [], timers = [], elements = [], handlers = {}, resizeObservers = [], host = { style: {}, clientWidth: 180, clientHeight: 120, getBoundingClientRect: () => ({ left: 0, top: 0 }), querySelectorAll: () => supportsRest ? dice : [] };
  const dice = classNames.map((className, index) => ({ className, parentNode: host, style: {}, getAttribute: (name) => name === 'data-dice-index' && sourceIndices ? String(sourceIndices[index]) : null, getBoundingClientRect: () => ({ width: 60, height: 60, left: index * 60, top: 0 }) }));
  const Node = function () {}, body = validObserverTarget ? Object.create(Node.prototype) : { nodeType: 1 };
  body.nodeType = 1; body.getAttribute = () => colors;
  const document = { body, querySelectorAll: selector => selector.includes('.rolling') ? dice.filter(die => /\brolling\b/.test(die.className)) : dice }, MutationObserver = function (callback) { this.disconnect = () => records.push({ type: 'disconnect' }); this.observe = (target, options) => records.push({ type: 'observe', target, options }); this.callback = callback; };
  const ResizeObserver = function (callback) { this.callback = callback; this.observe = () => {}; this.disconnect = () => {}; resizeObservers.push(this); };
  const context = { Promise, Math, setTimeout: (callback, delay) => timers.push({ callback, delay }), document, window: { document, ResizeObserver, addEventListener(type, fn) { handlers[type] = fn; }, Node: hasNodeType === false ? undefined : Node, MutationObserver, HogDice3DValueHighlight: { mark: (model, face) => records.push({ type: 'highlight', model, face }) }, HogDice3D: {
    config: (options) => records.push({ type: 'config', options }), preload: (selected) => records.push({ type: 'preload', selected }),
    create: (parent, options) => { records.push({ type: 'create', parent, options }); const element = { style: {}, ...(withLanding ? { getBoundingClientRect: () => ({ left: 4, top: 8, width: 60 }) } : {}) }; elements.push(element); return { element, roll: (value, rollOptions) => { records.push({ type: 'roll', value, options:rollOptions }); return Promise.resolve(value); }, destroy: () => records.push({ type: 'destroy' }) }; }
  } } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'hog-dice3d-assets.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'hog-dice-result-motion.js'), 'utf8'), context);
  context.HogDiceResultMotion = context.window.HogDiceResultMotion;
  vm.runInNewContext(source, context);
  return { records, timers, dice, elements, handlers, host, resizeObservers, hostStyle(value) { context.window.getComputedStyle = () => value; }, roll: context.window.HogDiceRoll };
}

async function complete(item) {
  var timers, rounds = 0;
  while (rounds < 4) { await new Promise((resolve) => setImmediate(resolve)); timers = item.timers.splice(0); timers.forEach((timer) => timer.callback()); rounds += 1; }
  await new Promise((resolve) => setImmediate(resolve));
}

test('nutzt nur das für das Spiel freigegebene Würfelset', async () => {
  const item = fixture('white', ['die rolling', 'die red rolling']), render = [], done = [];
  item.roll.play([2, 5], (values, rolling) => render.push({ values, rolling }), () => done.push(true));
  await complete(item);
  assert.deepEqual(Array.from(item.records.find((entry) => entry.type === 'preload').selected), ['white']);
  assert.deepEqual(item.records.filter((entry) => entry.type === 'create').map((entry) => entry.options.color), ['white', 'white']);
  assert.deepEqual(render, [{ values: [2, 5], rolling: true }, { values: [2, 5], rolling: false }]);
  assert.deepEqual(done, [true]);
});

test('behält die Knuddelkreuz-Farben getrennt und liefert das vorgegebene Ergebnis', async () => {
  const item = fixture('white,red,yellow,green,blue', ['cross-die white rolling', 'cross-die red rolling', 'cross-die blue rolling']);
  item.roll.play([1, 4, 6], () => {}, () => {});
  await complete(item);
  const rolls = item.records.filter((entry) => entry.type === 'roll');
  assert.deepEqual(Array.from(item.records.find((entry) => entry.type === 'preload').selected), ['white', 'red', 'yellow', 'green', 'blue']);
  assert.deepEqual(item.records.filter((entry) => entry.type === 'create').map((entry) => entry.options.color), ['white', 'red', 'blue']);
  assert.deepEqual(rolls.map((entry) => entry.value), [1, 4, 6]);
  assert.ok(rolls.every((entry) => Number.isInteger(entry.options.seed)));
});

test('behält nach der Landung einen ausgerichteten 3D-Ergebniswürfel', async () => {
  const item = fixture('white', ['die rolling'], true, null, true), done = [];
  item.roll.play([4], () => {}, () => done.push(true));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(item.timers.map((timer) => timer.delay), [360]);
  assert.deepEqual(done, []);
  item.timers.shift().callback();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(done, [true]);
  assert.equal(item.records.filter((entry) => entry.type === 'create').length, 2);
  assert.equal(item.records.filter((entry) => entry.type === 'create')[1].options.face, 4);
  assert.ok(item.records.filter((entry) => entry.type === 'create')[1].options.size < item.records.filter((entry) => entry.type === 'create')[0].options.size);
  assert.deepEqual(item.records.filter((entry) => entry.type === 'highlight').map((entry) => entry.face), [4]);
  assert.equal(item.records.filter((entry) => entry.type === 'observe').length, 1);
});

test('registriert die Ergebniswürfel-Beobachtung nur an einem echten Body-Element', async () => {
  const item = fixture('white', ['die rolling'], true, null, false);
  item.roll.play([4], () => {}, () => {});
  await complete(item);
  assert.equal(item.records.filter((entry) => entry.type === 'observe').length, 0);
});

test('überspringt die Nachbeobachtung ohne DOM-Node-Konstruktor', async () => {
  const item = fixture('white', ['die rolling'], true, null, true, false);
  item.roll.play([4], () => {}, () => {});
  await complete(item);
  assert.equal(item.records.filter((entry) => entry.type === 'observe').length, 0);
});

test('ordnet nach dem Behalten nur die tatsächlich geworfenen Würfel dreidimensional zu', async () => {
  const item = fixture('white', ['die rolling', 'die rolling'], true, [3, 4]);
  item.roll.play([1, 2, 3, 5, 6], () => {}, () => {});
  await complete(item);
  assert.deepEqual(item.records.filter((entry) => entry.type === 'roll').map((entry) => entry.value), [5, 6]);
  assert.deepEqual(item.records.filter((entry) => entry.type === 'create').slice(2).map((entry) => entry.options.face), [5, 6]);
});

test('meldet optional erst nach der Ergebnisbewegung bereit und verwirft eine überholte Freigabe', async () => {
  const item = fixture('red', ['die rolling'], true), ready = [], done = [];
  item.roll.play([4], () => {}, () => done.push(true), { onSettled() { ready.push('alt'); } });
  await new Promise(resolve => setImmediate(resolve));
  item.timers.shift().callback();
  assert.deepEqual(done, [true]); assert.deepEqual(ready, []);
  const oldTimers = item.timers.splice(0);
  item.roll.play([5], () => {}, () => {}, { onSettled() { ready.push('neu'); } });
  oldTimers.forEach(timer => timer.callback());
  assert.deepEqual(ready, []);
  await complete(item);
  assert.deepEqual(ready, ['neu']);
});

test('lässt ruhende Würfel nach einer Halteauswahl sofort erneut bedienen', () => {
  const item = fixture('red', ['die', 'die'], true);
  item.roll.show([4, 6]);
  assert.ok(item.dice.every(die => die.style.pointerEvents === ''));
  item.roll.show([4, 6]);
  assert.ok(item.dice.every(die => die.style.pointerEvents === ''));
});

test('sperrt während einer tatsächlichen Bewegung in den Ergebnisplatz bis zur Landung', async () => {
  const item = fixture('red', ['die rolling'], true, null, false, false, true);
  item.roll.play([4], () => {}, () => {});
  await new Promise(resolve => setImmediate(resolve));
  item.timers.shift().callback();
  assert.equal(item.dice[0].style.pointerEvents, 'none');
  item.timers.splice(0).forEach(timer => timer.callback());
  assert.equal(item.dice[0].style.pointerEvents, '');
});

test('ordnet ruhende Ergebniswürfel nach einem Größenwechsel den aktuellen Bedienflächen zu', () => {
  const item = fixture('red', ['die'], true); item.roll.show([4]);
  item.dice[0].getBoundingClientRect = () => ({ left: 100, top: 30, width: 50, height: 50 });
  item.handlers.resize();
  assert.equal(item.elements.at(-1).style.left, '103px');
  assert.equal(item.elements.at(-1).style.top, '23px');
});

test('lässt gehaltene Würfel sichtbar, während ausschließlich die übrigen rollen', async () => {
  const item = fixture('red', ['die held', 'die rolling'], true, [0, 1]);
  item.roll.play([4, 6], () => {}, () => {});
  assert.deepEqual(item.records.filter(entry => entry.type === 'create').map(entry => entry.options.face), [4, 6]);
  assert.deepEqual(item.records.filter(entry => entry.type === 'roll').map(entry => entry.value), [6]);
  await complete(item);
  assert.deepEqual(item.records.filter(entry => entry.type === 'create').map(entry => entry.options.face), [4, 6, 6]);
});

test('übernimmt auch erst nach dem Fensterereignis berechnete Ergebnisflächen ohne Beobachtungsschleife', () => {
  const item = fixture('red', ['die'], true); item.roll.show([4]);
  item.handlers.resize();
  const before = item.elements.length;
  item.dice[0].getBoundingClientRect = () => ({ left: 100, top: 30, width: 50, height: 50 });
  item.host.clientWidth = 160;
  item.resizeObservers.at(-1).callback();
  assert.equal(item.elements.length, before + 1);
  assert.equal(item.elements.at(-1).style.left, '103px');
  assert.equal(item.elements.at(-1).style.top, '23px');
  item.resizeObservers.at(-1).callback();
  assert.equal(item.elements.length, before + 1);
});

test('misst den Ergebnisplatz erst, wenn das neue 3D-Modell die Flexreihe nicht mehr verschiebt', () => {
  const item = fixture('red', ['die'], true);
  item.dice[0].getBoundingClientRect = () => ({ left: item.elements.some(element => element.style.position !== 'absolute') ? 120 : 100, top: 30, width: 50, height: 50 });
  item.roll.show([4]);
  assert.equal(item.elements.at(-1).style.left, '103px');
  assert.equal(item.elements.at(-1).style.top, '23px');
});

test('hält ruhende Würfel auch in einer flachen Ablage vollständig innerhalb der Fläche', () => {
  const item = fixture('red', ['die held'], true);
  item.host.clientHeight = 52;
  item.dice[0].getBoundingClientRect = () => ({ left: 0, top: 4, width: 44, height: 44 });
  item.roll.show([4]);
  assert.equal(item.elements.at(-1).style.top, '0px');
});

test('erhält in scrollbaren Ablagen die späteren Reihen und ihre Ausrichtung nach dem Scrollen', () => {
  const item = fixture('red', ['die secured'], true);
  item.host.clientHeight = 52; item.host.scrollHeight = 180; item.hostStyle({ overflowY: 'auto' });
  item.dice[0].getBoundingClientRect = () => ({ left: 0, top: 120 - (item.host.scrollTop || 0), width: 44, height: 44 });
  item.roll.show([4]); assert.equal(item.elements.at(-1).style.top, '112px');
  item.host.scrollTop = 80; item.handlers.resize();
  assert.equal(item.elements.at(-1).style.top, '112px');
});
