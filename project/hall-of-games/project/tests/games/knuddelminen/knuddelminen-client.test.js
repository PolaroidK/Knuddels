const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function element() {
  const listeners = {};
  return {
    children: [], dataset: {}, style: {}, listeners, classList: { contains() { return false; }, toggle() {} },
    addEventListener(type, listener) { listeners[type] = listener; },
    appendChild(child) { this.children.push(...(child.isFragment ? child.children : [child])); },
    setAttribute() {},
    set textContent(value) { this.children = []; this.value = value; },
    get textContent() { return this.value || ''; }
  };
}

function loadClient(withSound = false) {
  const elements = {}, board = element(), document = {
    getElementById(id) { return elements[id] || (elements[id] = id === 'board' ? board : element()); },
    createElement: element,
    createDocumentFragment() { const fragment = element(); fragment.isFragment = true; return fragment; }
  };
  let stateHandler, errorHandler; const sent = [], effects = [];
  const context = {
    document,
    window: {},
    Date,
    Number,
    String,
    Math,
    setInterval() { return { unref() {} }; },
    HogResignConfirmation: { attach() {} },
    HogVictory: { playForWinner(state, options) { if (state.winner === 'you') effects.push(options); } },
    HogKnuddelminenTransport: {
      connect() {}, onState(handler) { stateHandler = handler; }, onError(handler) { errorHandler=handler; }, reveal(...args) { sent.push(['reveal', ...args]); }, flag(...args) { sent.push(['flag', ...args]); }, resign() {}, replay() {}, close() {}
    }
  };
  context.window = context;
  document.body = { setAttribute() {}, getAttribute: () => 'knuddelminen' };
  const timers = [], sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelminen', withSound) : [];
  context.setTimeout = (work, delay) => timers.push({ work, delay });
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../src/client/app/game-notice.js'), 'utf8'), context);
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'client', 'games', 'knuddelminen', 'app', 'knuddelminen-game.js'), 'utf8');
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../src/client/games/knuddelminen/app/knuddelminen-result.js'), 'utf8'), context);
  vm.runInNewContext(source, context, { filename: 'knuddelminen-game.js' });
  return { sounds, timers, error: value=>errorHandler(value), board, elements, sent, effects, render: stateHandler };
}

test('Bestätigtes Aufdecken erklingt nach der Animation; Markierungen und Fehler bleiben stumm schaltbar',()=>{
  const f=loadClient({lifecycle:true}),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length,start=active();
  f.render(start);assert.equal(count('game-start'),1);f.render({...start,me:{...start.me,board:start.me.board.map((cell,i)=>({...cell,revealed:i===0}))}});
  assert.equal(count('piece-place'),0);f.timers.shift().work();assert.equal(count('piece-place'),1);
  f.sounds.setEnabled(false);const before=f.sounds.all.length;f.render({...start,me:{...start.me,board:start.me.board.map((cell,i)=>({...cell,flagged:i===1}))}});while(f.timers.length)f.timers.shift().work();f.error({message:'Abgewiesen'});assert.equal(f.sounds.all.length,before);
});

test('Solo-Minenverlust und Duellniederlage klingen erst nach der Aufdeckanimation', () => {
  const f = loadClient(true), end = { ...active(), phase: 'finished', result: { outcome: 'mine' }, me: { ...active().me, complete: true, outcome: 'mine' } };
  f.render(end); assert.equal(f.sounds.length, 0); assert.equal(f.timers[0].delay, 260); f.timers.shift().work();
  f.render(end); f.timers.shift().work(); assert.equal(f.sounds.length, 1);
  const duel = loadClient(true); duel.render({ ...end, solo: false, winner: '2', opponent: { id: '2', nick: 'Bea', safeRevealed: 3, complete: true } }); duel.timers.shift().work(); assert.equal(duel.sounds.length, 1);
  for (const outcome of ['cleared', 'resigned']) { const other = loadClient(true); other.render({ ...end, result: { outcome } }); other.timers.shift().work(); assert.equal(other.sounds.length, 0); }
});

test('zeigt vor dem sicheren ersten Klick das komplette verdeckte Feld', () => {
  const { board, render } = loadClient();
  render({
    phase: 'active', solo: true, startedAt: Date.now(), difficulty: { label: 'Klassisch', width: 10, height: 10, mines: 18 },
    me: { id: '1', nick: 'Alex', safeRevealed: 0, complete: false, board: null }, opponent: null, ranking: null, result: null, notice: 'Knuddelminen ist bereit.'
  });
  assert.equal(board.children.length, 100);
  assert.equal(board.style.gridTemplateRows, 'repeat(10, 1fr)');
  assert.ok(board.children.every((tile) => tile.className === 'mine-tile is-covered' && tile.disabled === false));
});

function active() { return { id: 'mine', phase: 'active', solo: true, startedAt: Date.now(), difficulty: { width: 2, height: 2, mines: 1 }, me: { id: '1', nick: 'Anna', safeRevealed: 0, complete: false, board: Array.from({ length: 4 }, () => ({ revealed: false, mine: false, flagged: false })) } }; }

test('zeigt die Neustartwarnung auch während eines noch nicht geräumten Minenfelds', () => {
  const f = loadClient(), notice = 'Die Hall of Games startet gleich neu.';
  f.render({ ...active(), notice });
  assert.equal(f.elements.status.hidden, false);
  assert.equal(f.elements.status.textContent, notice);
  f.render(active()); assert.equal(f.elements.status.hidden, true);
});

test('sperrt ein getroffenes Duellfeld und zeigt das gegnerische Weiterspielen ohne aktive Markierhinweise', () => {
  const f = loadClient(), next = active();
  next.solo = false; next.me.complete = true; next.me.outcome = 'mine';
  next.opponent = { nick: 'Ben', safeRevealed: 4, complete: false };
  f.render(next);
  assert.equal(f.elements.status.textContent, 'Mine erwischt · Gegner räumt weiter');
  assert.equal(f.elements.status.hidden, false);
  assert.equal(f.elements.remaining.hidden, true);
  assert.equal(f.elements.resign.hidden, true);
  assert.equal(f.elements['input-mode'].hidden, true);
  assert.ok(f.board.children.every(tile => tile.disabled));
  assert.equal(f.elements.outcome.hidden, true);
});
test('markiert per Touchmodus ohne aufzudecken und sperrt Eingaben nach Ende', () => {
  const f = loadClient(), state = active(); f.render(state);
  f.elements['flag-mode'].listeners.click();
  const tile = f.board.children[0]; tile.closest = () => tile;
  f.board.listeners.click({ target: tile }); f.board.listeners.click({ target: tile });
  assert.deepEqual(f.sent, [['flag', 0, 0], ['flag', 0, 0]]);
  f.elements['reveal-mode'].listeners.click(); f.board.listeners.click({ target: tile });
  assert.deepEqual(f.sent[2], ['reveal', 0, 0]);
  f.render({ ...state, phase: 'finished', result: { outcome: 'cleared' } });
  f.board.listeners.click({ target: tile });
  f.board.listeners.contextmenu({ target: tile, preventDefault() {} });
  assert.equal(f.sent.length, 3); assert.equal(f.elements.status.hidden, true);
  assert.equal(f.elements.remaining.hidden, true);
  assert.equal(f.effects.length, 1); assert.equal(f.effects[0].container, f.elements.outcome);
});

test('benennt eine verlorene Alleinpartie klar', () => {
  const { elements, render } = loadClient();
  render({
    phase: 'finished', solo: true, startedAt: Date.now(), difficulty: { label: 'Klassisch', width: 2, height: 2, mines: 1 },
    me: { id: '1', nick: 'Alex', safeRevealed: 1, complete: true, outcome: 'mine', board: [{ revealed: true, flagged: false, mine: true, adjacent: 0 }, { revealed: false, flagged: false, mine: false, adjacent: null }, { revealed: false, flagged: false, mine: false, adjacent: null }, { revealed: false, flagged: false, mine: false, adjacent: null }] },
    opponent: null, ranking: null, result: { outcome: 'mine' }, notice: 'Mine erwischt.'
  });
  assert.equal(elements.outcome.hidden, false);
  assert.equal(elements['outcome-title'].textContent, 'Verloren');
  assert.match(elements['outcome-detail'].textContent, /Mine erwischt/);
});
