const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../../src/client');
function source(file) { return fs.readFileSync(path.join(root, file), 'utf8'); }
function fixture() {
  const elements = {}, timers = [];
  function node() {
    const attributes = {}, classes = new Set();
    return { children: [], style: { setProperty() {} }, classList: { toggle(name, value) { if (value) classes.add(name); else classes.delete(name); }, contains: name => classes.has(name) },
      setAttribute: (name, value) => attributes[name] = value, getAttribute: name => attributes[name], appendChild(child) { this.children.push(child); },
      querySelectorAll(selector) { return selector === '.die' ? this.children.filter(c => c.className.includes('die')) : []; } };
  }
  const document = { getElementById: id => elements[id] || (elements[id] = node()), createElement: node };
  const context = { document, HogAssetUrl: value => value, window: { setTimeout: callback => { timers.push(callback); return timers.length; }, clearTimeout() {} } };
  vm.runInNewContext(source('games/knuddelzehn/app/knuddelzehn-interactions.js'), context);
  context.HogKnuddelzehnInteractions = context.window.HogKnuddelzehnInteractions;
  vm.runInNewContext(source('games/knuddelzehn/app/knuddelzehn-information.js'), context);
  context.HogKnuddelzehnInformation = context.window.HogKnuddelzehnInformation;
  vm.runInNewContext(source('games/knuddelzehn/app/knuddelzehn-renderer.js'), context);
  return { elements, renderer: context.window.HogKnuddelzehnRenderer };
}
function state(overrides) {
  return Object.assign({ id: 'test', phase: 'active', player: { id: '1', colour: 'red' }, turn: 'you', turnId: '1', turnNick: 'KnuddelzehnTest', turnColour: 'red', target: 10000, currentDice: [1, 5], securedDice: [], diceCount: 6, canRoll: false, pot: 0, players: [{ id: '1', nick: 'Alex', total: 900 }, { id: '2', nick: 'Sam', total: 0 }], notice: 'KnuddelzehnTest würfelt 2 Würfel.' }, overrides);
}
test('normale Wurfmeldungen erzeugen auch bei Knuddelzehn im Nick kein Ereignis', () => {
  const f = fixture(); f.renderer.present(state(), {});
  assert.equal(f.elements['round-result'].hidden, true);
});
test('zeigt nach Aufgabe genau das autoritative Ergebnis und sperrt auch alte Auswahlereignisse', () => {
  const f = fixture(); f.renderer.present(state(), {});
  f.renderer.present(state({ phase: 'finished', winnerId: '2', finishReason: 'resigned', ranking: [{ id: '2', nick: 'Sam', total: 0 }, { id: '1', nick: 'Alex', total: 900, resigned: true }] }), {});
  assert.equal(f.elements['round-result'].textContent, 'Sam gewinnt · 0 Punkte nach Aufgabe');
  assert.equal(f.elements.roll.disabled, true); assert.equal(f.elements.risk.hidden, true); assert.equal(f.elements.bank.hidden, true);
  f.renderer.updateSelection([0]); assert.equal(f.elements.risk.disabled, true); assert.equal(f.elements.bank.disabled, true);
  assert.equal(f.elements.hint.textContent, '');
  assert.ok(f.elements.players.children.slice(-2).every(row => !row.className.includes(' turn')));
});
test('behält alle schnellen Computerwürfe in Reihenfolge bis zum verzögerten Endzustand', () => {
  const timers = [], rolls = [], rendered = [], pendingRolls = [], interactions = { bind() {}, lock() {}, clear() {} };
  let onState;
  const context = { document: { getElementById: () => ({ hidden: true }) }, HogKnuddelzehnInteractions: interactions, HogKnuddelzehnRenderer: { present: s => rendered.push(s.phase), pending() {} }, HogKnuddelzehnTransport: { onState: cb => onState = cb, onError() {}, connect() {} }, HogDiceRoll: { show() {}, play: (values, render, done, options) => { rolls.push(Array.from(values)); render(values, true); pendingRolls.push(options.onSettled); } }, window: { setTimeout: cb => timers.push(cb) } };
  vm.runInNewContext(source('games/knuddelzehn/app/knuddelzehn-game.js'), context);
  const initial = state({ rollToken: 0 }); onState(initial); timers.shift()();
  [1, 2].forEach(token => onState(state({ rollToken: token, lastRoll: { token, playerId: '1', colour: 'red', values: [token], securedDice: [], diceCount: 6, pot: 0 } })));
  onState(state({ phase: 'finished', rollToken: 2 }));
  assert.deepEqual(rolls, [[1]]); assert.equal(rendered.includes('finished'), false);
  pendingRolls.shift()(); timers.shift()(); assert.deepEqual(rolls, [[1], [2]]);
  pendingRolls.shift()(); timers.shift()(); assert.equal(rendered.at(-1), 'finished');
});
