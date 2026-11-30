const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');

function fixture() {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/mau-mau/index.html'), 'utf8'));
  const create = document.createElement;
  function focusable(node) { node.focus = () => { document.activeElement = node; }; return node; }
  document.querySelectorAll('*').forEach(focusable);
  document.createElement = tag => focusable(create(tag));
  const queryAll = document.querySelectorAll;
  document.querySelectorAll = selector => selector === '#suit-picker button' ? document.getElementById('suit-picker').querySelectorAll('button') : queryAll(selector);
  let render, error;
  const sounds = [], sent = [], context = { document, setInterval() {},
    HogSound: { play: name => sounds.push(name) },
    HogMauMauMotion: { connect: fn => fn },
    HogMauMauTransport: { onState(fn) { render = fn; }, onError(fn) { error = fn; }, connect() {}, draw() { sent.push(['draw']); }, play(...args) { sent.push(['play', ...args]); }, mau() {}, catchMau() {}, resign() {}, replay() {} } };
  context.window = context;
  for (const file of ['app/game-notice.js', 'app/hog-board-result.js', 'app/hog-french-cards.js', 'games/mau-mau/app/mau-mau-cards.js', 'games/mau-mau/app/mau-mau-game.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  }
  const hand = [{ id: 'H-J', suit: 'H', rank: 'J' }, { id: 'H-4', suit: 'H', rank: '4' }];
  const player = { id: 'a', nick: 'Anna', colour: 'pink', hand, handCount: 2 };
  const state = { id: 'm', phase: 'active', turn: 'you', turnDeadline: null, player,
    players: [{ ...player, active: true }, { id: 'b', nick: 'Ben', colour: 'green', handCount: 3 }],
    top: { id: 'H-9', rank: '9', suit: 'H' }, currentSuit: 'H', legal: { cards: ['H-J', 'H-4'], draw: true, resign: true } };
  return { document, render, error, sounds, sent, state, el: id => document.getElementById(id) };
}

test('sperrt das einzige Deck während der Buben-Farbwahl und gibt es beim Abbrechen wieder frei', () => {
  const f = fixture(); f.render(f.state);
  f.el('hand').children[0].dispatch('click');
  assert.equal(f.el('suit-picker').hidden, false);
  assert.equal(f.el('deck').disabled, true);
  assert.equal(f.el('hint').textContent, 'Farbe wählen');
  f.el('deck').onclick(); assert.equal(f.sent.length, 0);
  f.el('suit-cancel').onclick();
  assert.equal(f.el('suit-picker').hidden, true);
  assert.equal(f.el('deck').disabled, false);
  f.el('deck').onclick(); assert.deepEqual(f.sent, [['draw']]);
});

test('sendet den Buben mit der gewählten Farbe und zeigt anschließend nur die erlaubte Kartenaktion', () => {
  const f = fixture(); f.render(f.state);
  f.el('hand').children[0].dispatch('click');
  f.el('suit-picker').querySelector('[data-suit="D"]').onclick();
  assert.deepEqual(f.sent, [['play', 'H-J', 'D']]);
  f.render({ ...f.state, legal: { ...f.state.legal, draw: false, cards: ['H-4'] } });
  assert.equal(f.el('hint').textContent, 'Gezogene Karte ablegen');
  assert.equal(f.el('deck').disabled, true);
  assert.equal(f.el('status').textContent, '');
  assert.equal(f.document.querySelector('.head').hidden, true);
});

test('gibt Neustartwarnungen Vorrang und zeigt am Ende genau eine Ergebnisszene ohne Zughinweis', () => {
  const f = fixture(), notice = 'Die Hall of Games startet gleich neu.';
  f.render({ ...f.state, notice }); assert.equal(f.el('hint').textContent, notice);
  const end = { ...f.state, phase: 'finished', winner: 'you', notice: 'Anna gewinnt.', legal: { cards: [], draw: false, resign: false } };
  f.render(end); f.render(end);
  assert.equal(f.document.querySelectorAll('#result').length, 1);
  assert.equal(f.el('status').textContent, ''); assert.equal(f.el('hint').textContent, '');
  assert.equal(f.el('deck').disabled, true);
  assert.equal(f.el('resign').hidden, true); assert.equal(f.el('replay').hidden, false);
});

test('spielt Fehler nur für die laufende Partie und keine verspätete Antwort nach Spielende', () => {
  const f = fixture(); f.render(f.state); f.error({ message: 'Die Karte ist nicht erlaubt.' });
  assert.deepEqual(f.sounds, ['action-error']);
  f.render({ ...f.state, phase: 'finished', winner: 'you', legal: { cards: [], draw: false, resign: false } });
  f.error({ message: 'Verspätete Antwort' });
  assert.deepEqual(f.sounds, ['action-error']);
});
