const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src');
function setup(withSound = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'client/games/halma/index.html'), 'utf8'));
  const backend = { HOG: { core: {}, game: {} } };
  for (const file of ['core/HogAiLevels.js', ...['HalmaGeometry', 'HalmaMoves', 'HalmaGoalDistance', 'HalmaComputer', 'HalmaSnapshot', 'HalmaMatch'].map(name => 'games/halma/domain/' + name + '.js')]) vm.runInNewContext(fs.readFileSync(path.join(root, 'backend', file), 'utf8'), backend);
  const geometry = backend.HOG.game.createHalmaGeometry(), moves = backend.HOG.game.createHalmaMoves(geometry), match = backend.HOG.game.createHalmaMatch(geometry, moves, backend.HOG.game.createHalmaComputer(geometry));
  const game = match.start([{ id: 'a', nick: 'Alex', colour: 'red' }, { id: 'b', nick: 'Bea', colour: 'blue' }]).game;
  let stateHandler, errorHandler, clockTick, resets = 0, sends = [], frames = [], victories = 0, onResign;
  const context = { document, setInterval(work) { clockTick = work; }, HogHalmaTransport: { onState(fn) { stateHandler = fn; }, onError(fn) { errorHandler = fn; }, connect() {}, move(token, to) { sends.push({ token, to }); return true; }, resign() { sends.push({type:'resign'}); return true; }, replay() {} }, HogResignConfirmation: { attach(button,work) { onResign=work; return { reset() { resets++; } }; } }, HogHalmaViewport: { refresh() {}, reset() {} }, HogRuntimeActivity: { animation(work) { frames.push(work); return { start() {} }; } }, HogVictoryFireworks: { play() { victories++; } } };
  context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'halma', withSound) : [];
  for (const file of ['app/hog-victory.js', ...['halma-well-map', 'halma-state', 'halma-playback', 'halma-board', 'halma-game'].map(name => 'games/halma/app/' + name + '.js')]) vm.runInNewContext(fs.readFileSync(path.join(root, 'client', file), 'utf8'), context, { filename: file });
  const send = () => stateHandler(match.snapshot(game, 'a'));
  const finishAnimations = () => { let steps = 0; while (frames.length) { const work = frames.shift(); while (work(steps * 50, 50) !== false) { assert.ok(++steps < 20000); } } };
  return { sounds, document, context, game, match, send, finishAnimations, error: message => errorHandler({ message }), sends, frames, tick: () => clockTick(), victories: () => victories, resets: () => resets, resign: () => onResign() };
}
test('Sternhalma vertont Start, Ankunft und Zugübernahme und bleibt während ausgeschalteter Töne still', () => {
  const f=setup({lifecycle:true});let now=1000;f.context.Date={now:()=>now};const count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  f.send();assert.equal(count('game-start'),1);let entry=f.match.available(f.game,f.game.players[0])[0];f.match.move('a',entry.token,entry.routes[0].to);f.send();assert.equal(count('piece-place'),0);
  f.sounds.setEnabled(false);f.sounds.setEnabled(true);f.finishAnimations();assert.equal(count('piece-place'),0);
  now+=1000;entry=f.match.available(f.game,f.game.players[1])[0];f.match.move('b',entry.token,entry.routes[0].to);f.send();f.finishAnimations();assert.equal(count('piece-place'),1);assert.equal(count('turn-notification'),1);
  f.error('Ungültiger Zug');assert.equal(count('action-error'),1);
});

test('Niederlagenton wartet auf die vollständige Halma-Zugfolge und erklingt einmal', () => {
  const f = setup(true); f.send();
  const entry = f.match.available(f.game, f.game.players[0])[0];
  f.match.move('a', entry.token, entry.routes[0].to); f.send(); f.match.resign('a'); f.send();
  assert.equal(f.sounds.length, 0); f.finishAnimations(); f.send(); assert.equal(f.sounds.length, 1);
});

test('echte Halma-Ansicht benennt Figuren/Ziele und erhält die Auswahl nach einer Ablehnung', () => {
  const value = setup(), { document, sends } = value; value.send();
  value.game.turnDeadline = Date.now() + 30000; value.send();
  const board = document.getElementById('board'), token = board.querySelector('button');
  assert.match(token.getAttribute('aria-label'), /Roter Knuddel \d+, Mulde \d+/); token.onclick();
  let target = board.querySelector('[data-cell]'); assert.equal(target.tagName, 'button'); assert.match(target.getAttribute('aria-label'), /Zielmulde \d+/);
  target.onclick(); assert.equal(sends.length, 1); assert.ok(board.querySelectorAll('button').every(button => button.disabled));
  value.error('Dieser Zug ist nicht erlaubt.'); value.tick(); assert.equal(document.getElementById('turn').textContent, 'Dieser Zug ist nicht erlaubt.');
  assert.equal(board.querySelector('[aria-pressed="true"]').dataset.token, token.dataset.token);
  target = board.querySelector('[data-cell]'); assert.equal(target.disabled, false); target.onclick(); assert.equal(sends.length, 2);
});
test('echte Ansicht spielt eigene und gegnerische Folge ab und wartet mit dem Ergebnis', () => {
  const value = setup(), { document, game, match } = value; value.send();
  let entry = match.available(game, game.players[0])[0]; match.move('a', entry.token, entry.routes[0].to); value.send();
  entry = match.available(game, game.players[1])[0]; match.move('b', entry.token, entry.routes[0].to); value.send();
  match.resign('b'); value.send();
  assert.equal(document.getElementById('result').hidden, true); assert.equal(value.victories(), 0);
  value.finishAnimations();
  assert.equal(document.getElementById('result').hidden, false); assert.equal(document.getElementById('turn').hidden, true);
  assert.equal(document.getElementById('resign').hidden, true); assert.equal(document.querySelectorAll('.active-player').length, 0);
  assert.equal(document.getElementById('board-hint').hidden, true);
  assert.equal(document.getElementById('board').querySelectorAll('button').length, 0); assert.ok(value.resets() > 0);
  assert.equal(value.victories(), 1); value.send(); assert.equal(value.victories(), 1);
});
test('beim Wiederöffnen einer beendeten Partie erscheint genau eine Brett-Ergebnisszene', () => {
  const value = setup(); value.match.resign('b'); value.send(); value.send();
  assert.equal(value.document.getElementById('result').hidden, false); assert.equal(value.victories(), 1);
  assert.equal(value.document.querySelectorAll('#result').length, 1);
});
test('Sprungfolge pausiert im Hintergrund und wird im Vordergrund vollständig fortgesetzt', () => {
  const value = setup(), { document, context } = value, callbacks = new Map(), listeners = {}; let handle = 0, now = 0;
  document.hidden = false; document.visibilityState = 'visible'; document.addEventListener = (type, work) => { listeners[type] = work; };
  context.requestAnimationFrame = work => { callbacks.set(++handle, work); return handle; }; context.cancelAnimationFrame = id => callbacks.delete(id);
  vm.runInNewContext(fs.readFileSync(path.join(root, 'client/app/hog-runtime-activity.js'), 'utf8'), context);
  function tick() { now += 50; const work = [...callbacks.values()]; callbacks.clear(); work.forEach(callback => callback(now)); }
  value.send(); const state = context.HogHalmaState.expand(value.match.snapshot(value.game, 'a')), piece = state.pieces[0], board = document.getElementById('board'); let done = 0;
  context.HogHalmaBoard.animate(board, state, { type: 'move', token: piece.id, from: piece.position, path: ['0:0', '2:0', '4:0'], to: '4:0' }, () => done++);
  for (let index = 0; index < 4; index++) tick();
  const before = board.querySelector('.moving-token').style.top;
  document.hidden = true; document.visibilityState = 'hidden'; listeners.visibilitychange();
  for (let index = 0; index < 100; index++) tick();
  assert.equal(done, 0); assert.equal(board.querySelector('.moving-token').style.top, before); assert.equal(callbacks.size, 0);
  document.hidden = false; document.visibilityState = 'visible'; listeners.visibilitychange();
  for (let index = 0; index < 24; index++) tick();
  assert.equal(done, 1); assert.equal(board.querySelectorAll('.moving-token').length, 0);
});

test('bestätigte Aufgabe sperrt auch im Gegnerzug sofort und lässt Fehler ausdrücklich erneut zu', () => {
 const f=setup();f.game.turnIndex=1;f.send();assert.equal(f.resign(),true);
 assert.equal(f.document.getElementById('resign').disabled,true);assert.equal(f.resign(),false);
 assert.equal(f.sends.filter(x=>x.type==='resign').length,1);
 f.error('Aufgabe abgewiesen');assert.equal(f.document.getElementById('resign').disabled,false);
 assert.equal(f.document.getElementById('turn').textContent,'Aufgabe abgewiesen');
 assert.equal(f.resign(),true);assert.equal(f.sends.filter(x=>x.type==='resign').length,2);
});
