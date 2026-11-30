const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage, isVisible } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');
function fixture(withSound = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/knuno/index.html'), 'utf8')), sent = [], effects = [];
  const create = document.createElement, timers = [];
  function focusable(node) { node.focus = () => { document.activeElement = node; }; return node; }
  document.querySelectorAll('*').forEach(focusable); document.createElement = tag => focusable(create(tag));
  let receive, tick, error;
  const context = { document, Date, setInterval(fn) { tick = fn; }, setTimeout(fn) { timers.push(fn); }, HogResignConfirmation: { attach() { return { reset() {} }; } },
    HogKnunoTransport: { onState(fn) { receive = fn; }, onError(fn) { error = fn; }, connect() {}, ping() {}, play(...args) { sent.push(args); }, draw() { sent.push(['draw']); }, call() { sent.push(['call']); }, catchMiss() { sent.push(['catch']); }, resign() {}, replay() {} },
    HogVictoryFireworks: { play(options) { effects.push(options); } } };
  context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuno', withSound) : [];
  for (const file of ['app/hog-board-result.js', 'app/hog-victory.js', 'app/game-notice.js', 'games/knuno/app/knuno-information.js', 'games/knuno/app/knuno-sounds.js', 'games/knuno/app/knuno-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  const state = { id: 'one', phase: 'active', turn: 'you', player: { nick: 'Anna', count: 2, cards: [{ id: 'wild', value: 'wild', colour: 'wild' }, { id: 'one', value: 1, colour: 'red' }] }, opponent: { nick: 'Ben', count: 2 }, top: { id: 'top', value: 3, colour: 'red' }, legal: { cards: ['wild', 'one'], draw: true, call: true, catch: true } };
  return { sounds, document, state, sent, effects, render: receive, error, tick: () => tick(), complete() { while (timers.length) timers.shift()(); } };
}
test('Mischen, Ziehen und Ablegen sind an bestätigte Kartenstände gebunden und abschaltbar', () => {
  const f = fixture({ lifecycle: true }), count = name => f.sounds.all.filter(url => url.includes('hog-' + name + '.wav')).length;
  f.render(f.state); assert.equal(count('card-shuffle'), 1);
  const drawn = { ...f.state, opponent: { ...f.state.opponent, count: 3 } }; f.render(drawn); assert.equal(count('card-draw'), 1);
  const played = { ...drawn, turn: 'opponent', top: { id: 'play-1', colour: 'red', value: 4 } }; f.render(played); assert.equal(count('card-play'), 0);
  f.sounds.setEnabled(false); f.complete(); assert.equal(count('card-play'), 0); f.sounds.setEnabled(true);
  f.render({ ...played, turn: 'you', top: { id: 'play-2', colour: 'red', value: 5 } }); f.complete(); assert.equal(count('card-play'), 1); assert.equal(count('turn-notification'), 1);
});

test('Niederlagenton wartet auf die letzte Kartenbewegung und erklingt einmal', () => {
  const f = fixture(true); f.render(f.state);
  const end = { ...f.state, phase: 'finished', winner: 'opponent', top: { id: 'last', colour: 'red', value: 4 }, legal: { cards: [], draw: false } };
  f.render(end); assert.equal(f.sounds.length, 0); f.complete(); f.render(end); assert.equal(f.sounds.length, 1);
});

test('Knuno erhält Handknoten, Scrollposition und Farbwahl beim Herzschlag', () => {
  const f = fixture(); f.render(f.state);
  const hand = f.document.getElementById('hand'), cards = [...hand.children]; hand.scrollLeft = 85;
  cards.find(card => card.classList.contains('wild')).onclick(); f.tick();
  assert.deepEqual(hand.children, cards); assert.equal(hand.scrollLeft, 85);
  f.document.querySelector('[data-colour="blue"]').onclick(); assert.deepEqual(f.sent, [['wild', 'blue']]);
});
test('Knuno zeigt den Abschluss einmal am Tisch und sperrt alte Aktionen und Farbwahl', () => {
  const f = fixture(); f.render(f.state); f.document.getElementById('hand').children.find(card => card.classList.contains('wild')).onclick();
  f.render({ ...f.state, phase: 'finished', winner: 'you', notice: 'Anna gewinnt.' }); f.tick();
  assert.equal(f.document.getElementById('hint').textContent, '');
  assert.equal(f.document.querySelector('.hog-board-result-title').textContent, 'Anna gewinnt.');
  assert.equal(isVisible(f.document.getElementById('status')), false);
  assert.equal(isVisible(f.document.getElementById('colours')), false);
  for (const id of ['deck', 'call', 'catch']) assert.equal(f.document.getElementById(id).disabled, true);
  f.document.querySelector('[data-colour="blue"]').onclick(); assert.equal(f.sent.length, 0);
  assert.equal(f.effects.length, 1); assert.equal(f.effects[0].container, f.document.querySelector('.hog-board-result'));
  assert.equal(isVisible(f.document.getElementById('replay')), true);
});

test('Farbwahl sperrt Deck und Hand, lässt sich abbrechen und zeigt die aktive Farbe', () => {
  const f = fixture(); f.render({ ...f.state, colour: 'green' });
  f.document.getElementById('hand').children.find(card => card.classList.contains('wild')).onclick();
  assert.equal(f.document.getElementById('deck').disabled, true);
  assert.ok(f.document.getElementById('hand').children.every(card => card.disabled));
  assert.equal(f.document.getElementById('hint').textContent, 'Farbe wählen');
  assert.equal(f.document.getElementById('current-colour').textContent, 'Farbe: Grün');
  f.document.getElementById('colour-cancel').onclick();
  assert.equal(f.document.getElementById('colours').hidden, true);
  assert.equal(f.document.getElementById('deck').disabled, false);
  assert.equal(f.sent.length, 0);
});

test('Schlusskarte wird vor der gemeinsamen Ergebnisszene animiert und sperrt Folgeklicks', () => {
  const f = fixture(); f.render(f.state);
  f.render({ ...f.state, phase: 'finished', winner: 'you', notice: 'Anna gewinnt.', top: { id: 'last', colour: 'red', value: 1 } });
  const copy = f.document.querySelector('.hog-board-result-copy');
  assert.equal(copy.hidden, true);
  assert.ok(f.document.getElementById('hand').children.every(card => card.disabled));
  f.complete();
  assert.equal(copy.hidden, false);
  assert.equal(f.effects.length, 1);
  assert.equal(f.document.getElementById('replay').disabled, false);
});

test('Fehler und Neustartwarnungen ersetzen die gewöhnliche Aktionsanzeige', () => {
  const f = fixture(); f.render(f.state); f.error({ message: 'Diese Karte passt gerade nicht.' });
  assert.equal(f.document.getElementById('hint').textContent, 'Diese Karte passt gerade nicht.');
  f.render({ ...f.state, notice: 'Die Hall of Games startet gleich neu.' });
  assert.equal(f.document.getElementById('hint').textContent, 'Die Hall of Games startet gleich neu.');
});

test('Ruf und Fangchance erscheinen nur im passenden Zustand und sperren bis zur Antwort', () => {
  const f = fixture();
  const one = { ...f.state, player: { ...f.state.player, count: 1 }, opponent: { ...f.state.opponent, count: 1 } };
  f.render(one);
  assert.equal(f.document.getElementById('you-cards').textContent, 'Karte');
  assert.match(f.document.getElementById('hint').textContent, /Knuddel rufen/);
  f.document.getElementById('call').onclick();
  assert.deepEqual(f.sent, [['call']]);
  assert.equal(f.document.getElementById('deck').disabled, true);
  assert.equal(f.document.getElementById('catch').disabled, true);
  f.render({ ...one, player: { ...one.player, called: true }, legal: { ...one.legal, call: false } });
  assert.equal(f.document.getElementById('call').hidden, true);
  assert.equal(f.document.getElementById('you-call').hidden, false);
  assert.match(f.document.getElementById('hint').textContent, /jetzt erwischen/);
  f.document.getElementById('catch').onclick();
  assert.deepEqual(f.sent, [['call'], ['catch']]);
  f.render({ ...one, opponent: { ...one.opponent, count: 3 }, legal: { ...one.legal, call: false } });
  assert.equal(f.document.getElementById('opponent-cards').textContent, 'Karten');
  assert.equal(f.document.getElementById('catch').hidden, true);
  f.render({ ...one, turn: 'opponent', player: { ...one.player, count: 3 }, notice: 'Ben erwischt Anna ohne Knuddel!', legal: { cards: [], call: false, draw: false } });
  assert.equal(f.document.getElementById('hint').textContent, 'Ben erwischt Anna ohne Knuddel! · 2 Strafkarten');
});
