const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client/games/knuddelzehn');

function state(overrides) {
  return Object.assign({ phase: 'active', player: { id: '1', colour: 'red' }, turn: 'you', turnId: '1', turnNick: 'Alex', turnColour: 'red', target: 10000, currentDice: [], securedDice: [], diceCount: 6, canRoll: true, pot: 0, rollToken: 0, players: [{ id: '1', nick: 'Alex', total: 0 }, { id: '2', nick: 'Sam', total: 0 }], notice: 'Bereit.' }, overrides);
}
function fixture() {
  const document = parsePage(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), timers = [], rolls = [], sent = [];
  let receive, error;
  const context = { document, HogAssetUrl: value => value, HogResignConfirmation: { attach() {} },
    HogKnuddelzehnTransport: { onState: cb => receive = cb, onError: cb => error = cb, connect() {}, ...Object.fromEntries(['roll', 'risk', 'bank', 'resign', 'replay'].map(action => [action, indexes => { sent.push({ action, indexes }); return true; }])) },
    HogDiceRoll: { show() {}, play(values, render, done, options) { render(values, true); rolls.push({ settle() { render(values, false); done(); options.onSettled(); } }); } },
    window: { setTimeout(cb, delay) { const timer = { cb, delay }; timers.push(timer); return timer; }, clearTimeout(timer) { const index = timers.indexOf(timer); if (index >= 0) timers.splice(index, 1); } } };
  ['interactions', 'information', 'renderer', 'game'].forEach(name => {
    vm.runInNewContext(fs.readFileSync(path.join(root, 'app', 'knuddelzehn-' + name + '.js'), 'utf8'), context);
    const exported = 'HogKnuddelzehn' + name[0].toUpperCase() + name.slice(1);
    context[exported] = context.window[exported];
  });
  const el = id => document.getElementById(id);
  return { document, el, sent, rolls, receive: value => receive(value), error: value => error(value), flush() { timers.splice(0).forEach(timer => timer.cb()); }, pick(index) { el('dice').dispatch('click', { target: el('dice').querySelectorAll('.die')[index] }); }, click: id => el(id).dispatch('click') };
}

test('zeigt vor dem ersten Wurf keine erfundenen Ergebniswürfel', () => {
  const f = fixture(); f.receive(state()); f.flush();
  assert.equal(f.el('dice').querySelectorAll('.die').length, 0);
  assert.equal(f.el('roll').disabled, false);
  assert.equal(f.el('hint').textContent, 'Würfeln');
});

test('sperrt sofort nach Versand und erst nach der vollständigen Landung wieder frei', () => {
  const f = fixture(); f.receive(state()); f.flush(); f.click('roll'); f.click('roll');
  assert.equal(f.sent.length, 1); assert.equal(f.el('roll').disabled, true); assert.equal(f.el('resign').disabled, true);
  f.receive(state({ rollToken: 1, canRoll: false, currentDice: [1, 5, 3], lastRoll: { token: 1, playerId: '1', colour: 'red', values: [1, 5, 3], securedDice: [], pot: 0, diceCount: 6 } }));
  assert.ok(f.el('dice').querySelectorAll('.die').every(die => die.disabled));
  f.pick(0); f.click('bank'); assert.equal(f.sent.length, 1);
  f.rolls.shift().settle(); assert.ok(f.el('dice').querySelectorAll('.die').every(die => die.disabled));
  f.flush(); assert.ok(f.el('dice').querySelectorAll('.die').every(die => !die.disabled));
  f.pick(0); assert.equal(f.el('selection-label').textContent, '100 Punkte gewählt');
  f.click('risk'); assert.equal(f.sent.at(-1).action, 'risk'); assert.equal(f.el('bank').disabled, true);
});

test('ungültige Auswahl bleibt ohne Sicherung; Fehler gibt die gültige Auswahl wieder frei', () => {
  const f = fixture(); f.receive(state({ currentDice: [1, 5, 3], canRoll: false })); f.flush();
  f.pick(2); assert.equal(f.el('hint').textContent, 'Diese Auswahl zählt nicht');
  assert.equal(f.el('bank').disabled, true); f.click('bank'); assert.equal(f.sent.length, 0);
  f.pick(2); f.pick(1); f.click('bank'); assert.equal(f.sent.at(-1).action, 'bank');
  assert.equal(f.el('bank').disabled, true);
  f.error({ message: 'Diese Aktion ist nicht erlaubt.' });
  assert.equal(f.el('hint').textContent, 'Diese Aktion ist nicht erlaubt.');
  assert.equal(f.el('bank').disabled, false); assert.equal(f.el('resign').disabled, false);
});

test('Fehlwurf bleibt nach der sichtbaren Würfelsequenz die einzige Ereignismeldung', () => {
  const f = fixture(); f.receive(state()); f.flush();
  f.receive(state({ rollToken: 1, turn: 'opponent', turnId: '2', turnNick: 'Sam', canRoll: false, notice: 'Knuddelzehn! Alex verliert 250 Punkte.', lastRoll: { token: 1, playerId: '1', colour: 'red', values: [2, 3, 4, 6, 2, 3], securedDice: [], pot: 250, diceCount: 6 } }));
  assert.equal(f.el('round-result').hidden, true);
  f.rolls.shift().settle();
  assert.equal(f.el('round-result').hidden, false);
  assert.equal(f.el('round-result').textContent, 'Knuddelzehn! Alex verliert 250 Punkte.');
  assert.equal(f.el('hint').textContent, '');
  assert.equal(f.el('resign').disabled, true);
  f.flush(); assert.equal(f.el('resign').disabled, false);
});

test('eigene Aufgabe zeigt den persönlichen Abschluss statt eines erfundenen Unentschiedens', () => {
  const f = fixture(); f.receive(state()); f.flush();
  f.receive(state({ phase: 'finished', personalExit: true, ranking: null, canRoll: false })); f.flush();
  assert.equal(f.el('round-result').textContent, 'Du hast aufgegeben. Die anderen spielen weiter.');
  assert.equal(f.el('hint').textContent, ''); assert.equal(f.el('replay').hidden, false);
  f.click('replay'); assert.equal(f.sent.at(-1).action, 'replay');
});
