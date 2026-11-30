const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const client = path.resolve(__dirname, '../../../src/client');
function card(suit, rank) { return { id: suit + '-' + rank, suit, rank }; }
function state(overrides) {
  return Object.assign({ round: 1, phase: 'active', turnId: '1', turn: 'you', player: { id: '1', eliminated: false, value: 24, hand: [card('H', '7'), card('H', '8'), card('H', '9')] }, table: [card('C', 'A'), card('C', 'K'), card('C', 'Q')], players: [{ id: '1', nick: 'Alex', colour: 'red', lives: 3, handCount: 3 }, { id: '2', nick: 'Sam', colour: 'yellow', lives: 3, handCount: 3 }], legal: { swap: true, all: true, push: true, knock: true } }, overrides);
}
function fixture() {
  const document = parsePage(fs.readFileSync(path.join(client, 'games/knack/index.html'), 'utf8')), timers = [], sent = [];
  let receive, error, tick;
  const context = { document, Date, HogAssetUrl: value => value, setTimeout(fn, delay) { const timer = { fn, delay }; timers.push(timer); return timer; }, clearTimeout(timer) { const index = timers.indexOf(timer); if (index >= 0) timers.splice(index, 1); }, setInterval(fn) { tick = fn; },
    HogKnackTransport: { connect() {}, onState(fn) { receive = fn; }, onError(fn) { error = fn; }, ...Object.fromEntries(['swap', 'swapAll', 'push', 'knock', 'resign', 'replay'].map(action => [action, (...args) => { sent.push({ action, args }); return true; }])) } };
  context.window = context;
  ['app/hog-french-cards.js', 'app/hog-board-result.js', ...['cards', 'results', 'motion', 'view', 'game'].map(name => 'games/knack/app/knack-' + name + '.js')].forEach(file => vm.runInNewContext(fs.readFileSync(path.join(client, file), 'utf8'), context));
  const el = id => document.getElementById(id);
  return { document, el, sent, receive: next => receive(next), error: next => error(next), tick: () => tick(), click: id => el(id).onclick(), card: (area, index) => el(area).querySelectorAll('.knack-card')[index], pick(area, index) { this.card(area, index).dispatch('click'); }, timer(delay) { const index = timers.findIndex(timer => timer.delay === delay); assert.notEqual(index, -1); timers.splice(index, 1)[0].fn(); } };
}

test('Knack erhält erste Auswahl, Tastaturziel und Gegenkarten bis zum vollständigen Tausch', () => {
  const f = fixture(); f.receive(state()); const first = f.card('hand', 0);
  f.pick('hand', 0); assert.equal(first.getAttribute('aria-pressed'), 'true'); assert.equal(f.el('hint').textContent, 'Tischkarte wählen');
  f.tick(); assert.equal(f.card('hand', 0), first);
  f.pick('table', 1); assert.deepEqual(f.sent, [{ action: 'swap', args: ['H-7', 'C-K'] }]);
  assert.ok(f.el('hand').querySelectorAll('.knack-card').every(card => card.disabled));
  f.pick('table', 2); f.click('all'); f.click('knock'); assert.equal(f.sent.length, 1);
});

test('Knack sperrt bis zum Ende der Kartenankunft und zeigt ein Ergebnis erst danach genau einmal', () => {
  const f = fixture(); f.receive(state()); f.click('all');
  const final = state({ phase: 'finished', winnerId: '2', result: { kind: 'resign', actor: '1' }, revealed: [] });
  f.receive(final); assert.equal(f.document.querySelectorAll('.hog-board-result').length, 0);
  f.timer(240); assert.equal(f.document.querySelectorAll('.hog-board-result').length, 0);
  assert.ok(f.el('hand').querySelectorAll('.knack-card').every(card => card.disabled));
  f.click('all'); assert.equal(f.sent.length, 1);
  f.timer(520); assert.equal(f.document.querySelectorAll('.hog-board-result').length, 1);
  assert.equal(f.el('hint').textContent, ''); assert.equal(f.el('replay').hidden, false);
  assert.ok(['all', 'push', 'knock'].every(id => f.el(id).disabled));
  f.receive(final); assert.equal(f.document.querySelectorAll('.hog-board-result').length, 1);
  f.click('replay'); assert.equal(f.sent.at(-1).action, 'replay');
});

test('Knack gibt einen abgelehnten Zug frei und zeigt den Fehler in der einzigen Handlungsanzeige', () => {
  const f = fixture(); f.receive(state()); f.click('push');
  assert.equal(f.el('all').disabled, true); f.error({ message: 'Du bist nicht am Zug.' });
  assert.equal(f.el('hint').textContent, 'Du bist nicht am Zug.'); assert.equal(f.el('all').disabled, false);
  assert.equal(f.el('resign').disabled, false); assert.equal(f.el('status'), null);
});

test('zeigt den persönlichen Abschied zu viert nach der Animation und gibt die Lobbyaktion frei', () => {
  const players = ['red', 'yellow', 'blue', 'green'].map((colour, index) => ({ id: String(index + 1), nick: 'Person ' + (index + 1), colour, lives: 3, handCount: 3 }));
  const f = fixture(); f.receive(state({ players }));
  const own = state({ id: 'knack-1', players, phase: 'finished', personalExit: true, player: { id: '1', eliminated: true, resigned: true, value: 24, hand: [card('H', '7')] }, result: { kind: 'resign', actor: '1' }, revealed: [], winnerId: null });
  f.receive(own); f.timer(240); assert.equal(f.document.querySelectorAll('.hog-board-result').length, 0);
  f.timer(520); assert.match(f.el('reveal').textContent, /Du hast aufgegeben/);
  assert.doesNotMatch(f.el('reveal').textContent, /Unentschieden|nächste Runde/);
  assert.equal(f.el('replay').hidden, false); assert.equal(f.el('hint').textContent, '');
  f.click('replay'); assert.equal(f.sent.at(-1).action, 'replay');
});

test('Aufgabe lässt sich abbrechen und sperrt während der Entscheidung alle Spielzüge', () => {
  const f = fixture(); f.receive(state()); f.click('resign');
  assert.equal(f.el('resign').textContent, 'Wirklich aufgeben?'); assert.equal(f.el('resign-cancel').hidden, false);
  f.pick('hand', 0); f.click('all'); assert.equal(f.sent.length, 0);
  f.click('resign-cancel'); assert.equal(f.el('all').disabled, false);
  f.click('resign'); f.click('resign'); f.click('resign'); assert.equal(f.sent.length, 1); assert.equal(f.sent[0].action, 'resign');
});
