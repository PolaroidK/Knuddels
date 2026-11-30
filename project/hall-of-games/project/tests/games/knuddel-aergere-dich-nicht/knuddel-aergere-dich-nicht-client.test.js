const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { setup, plain } = require('./aergere-fixture'), { parsePage } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client'), gamePath = 'games/knuddel-aergere-dich-nicht/';
function fixture(count = 2, withSound = false) {
  const backend = setup(count), game = backend.match.start(backend.players).game;
  const document = parsePage(fs.readFileSync(path.join(root, gamePath, 'index.html'), 'utf8')); let receive, onError, now = 0, handle = 0, clears = 0;
  const frames = new Map(), timers = new Map(), diceCallbacks = [], rolls = [], sent = [], finales = [];
  document.hidden = false; document.visibilityState = 'visible';
  const resign = document.getElementById('resign'); resign.insertAdjacentElement = (where, node) => { const parent = resign.parentNode; parent.insertBefore(node, parent.children[parent.children.indexOf(resign) + 1]); };
  const context = { document, Client: { pageData: { sound: true } }, HogAergereTransport: { onState(work) { receive = work; }, onError(work) { onError = work; }, connect() {}, roll() { sent.push({ type: 'roll' }); return true; }, move(id) { sent.push({ type: 'move', id }); return true; }, resign() { sent.push({ type: 'resign' }); return true; }, replay() { sent.push({ type: 'replay' }); return true; } }, HogDiceArena: { roll(options) { rolls.push(options); diceCallbacks.push(options.onDone); }, show() {}, clear() { clears++; } }, HogVictoryFireworks: { play(options) { finales.push(options); } }, requestAnimationFrame(work) { frames.set(++handle, work); return handle; }, cancelAnimationFrame(id) { frames.delete(id); }, setTimeout(work, delay) { timers.set(++handle, { work, delay }); return handle; }, clearTimeout(id) { timers.delete(id); }, addEventListener() {} }; context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddel-aergere-dich-nicht', withSound) : [];
  for (const file of ['app/hog-runtime-activity.js', 'app/hog-event-playback.js', 'app/hog-resign-confirmation.js', 'app/hog-victory.js', ...['geometry', 'event-state', 'board', 'game'].map(name => gamePath + 'app/knuddel-aergere-dich-nicht-' + name + '.js')]) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  function tick() { now += 50; const work = [...frames.values()]; frames.clear(); work.forEach(callback => callback(now)); }
  function flush() { let steps = 0; while (frames.size || diceCallbacks.length) { while (diceCallbacks.length) diceCallbacks.shift()(); tick(); assert.ok(++steps < 10000); } }
  const send = (state = backend.match.snapshot(game, backend.players[0].id)) => receive(state);
  return { sounds, ...backend, game, context, document, frames, rolls, sent, finales, send, tick, flush, error: message => onError({ message }), clears: () => clears };
}
test('Bewegungstöne folgen der Landung und respektieren die gemeinsame Stummschaltung',()=>{
  const count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  const f=fixture(2,{lifecycle:true});f.game.players[0].tokens[0].progress=3;f.game.players[1].tokens[0].progress=24;f.send();assert.equal(count('game-start'),1);
  f.match.roll(f.players[0].id,1);f.send();f.flush();f.match.move(f.players[0].id,f.game.legal[0]);f.send();assert.equal(count('piece-capture'),0);f.flush();assert.equal(count('piece-capture'),1);
  f.sounds.setEnabled(false);const before=f.sounds.all.length;f.error('Abgewiesen');assert.equal(f.sounds.all.length,before);
});

test('Niederlagenton wartet auf den letzten gegnerischen Zielzug', () => {
  const f = fixture(2, true); f.game.turnIndex = 1;
  f.game.players[1].tokens.forEach((token, i) => { token.progress = i === 3 ? 39 : 40 + i; }); f.send();
  assert.equal(f.match.roll(f.players[1].id, 4).error, undefined); f.send(); f.flush();
  assert.equal(f.match.move(f.players[1].id, f.game.legal[0]).error, undefined); f.send(); assert.equal(f.sounds.length, 0);
  f.flush(); f.send(); f.flush(); assert.equal(f.sounds.length, 1); assert.equal(f.finales.length, 0);
});

test('abgewiesener Wurf wird erneut bedienbar; Fehlertext bleibt unabhängig vom Countdown', () => {
  const f = fixture(); f.send(); const roll = f.document.getElementById('roll'); roll.onclick(); assert.equal(roll.disabled, true);
  f.error('Gerade nicht möglich'); assert.equal(roll.disabled, false); assert.equal(f.document.getElementById('action-error').textContent, 'Gerade nicht möglich');
  assert.equal(f.document.getElementById('turn').hidden, true);
  roll.onclick(); assert.equal(f.sent.filter(entry => entry.type === 'roll').length, 2);
});
test('Wiederaufnahme unterbricht keinen Wurf; Ausrücken, Folgezug und gegnerische Farbe bleiben korrekt', () => {
  const f = fixture(); f.send(); f.match.roll(f.players[0].id, 6); const packet = f.match.snapshot(f.game, f.players[0].id); f.send(packet);
  const clears = f.clears(); f.send({ ...plain(packet), restore: true }); assert.equal(f.clears(), clears); assert.equal(f.rolls.length, 1);
  assert.equal(f.rolls[0].board, f.document.getElementById('board-viewport')); f.flush();
  const choices = f.document.getElementById('board').querySelectorAll('button').filter(button => !button.disabled); assert.equal(choices.length, 4); assert.ok(choices.every(button => button.getAttribute('aria-label')));
  choices[0].onclick(); assert.equal(f.sent.at(-1).type, 'move'); f.match.move(f.players[0].id, f.game.legal[0]); f.send(); f.flush();
  assert.equal(f.game.turnIndex, 0); assert.equal(f.document.getElementById('roll').disabled, false);
  f.match.roll(f.players[0].id, 1); f.match.move(f.players[0].id, f.game.legal[0]); f.match.roll(f.players[1].id, 2); f.send(); f.flush();
  assert.deepEqual(f.rolls.map(roll => roll.colours), ['red', 'red', 'yellow']);
});
test('Schlag zeigt zuerst die vollständige Bewegung, dann den Rückzug aus der tatsächlichen Gegnermulde', () => {
  const f = fixture(); f.game.players[0].tokens[0].progress = 3; f.game.players[1].tokens[0].progress = 24; f.send();
  f.match.roll(f.players[0].id, 1); f.send(); f.flush(); f.match.move(f.players[0].id, f.game.legal[0]); f.send();
  let guard = 0; while (!f.document.querySelector('.struck')) { f.tick(); assert.ok(++guard < 100); }
  const moving = f.document.querySelector('.struck'), victim = f.match.snapshot(f.game, f.players[0].id).tokens[4];
  const before = { ...victim, progress: 24 }, geometryState = f.match.snapshot(f.game, f.players[0].id); geometryState.tokens[4] = before;
  const at = f.context.HogAergereGeometry.place(geometryState, before, 24); assert.equal(moving.style.left, at.x + '%'); assert.equal(moving.style.top, at.y + '%');
  f.flush(); assert.equal(f.game.players[1].tokens[0].progress, -1); assert.equal(f.document.querySelector('.moving-token'), null);
});
test('ausgelassene Zustände holen nach der Animation auf und erlauben danach einen weiteren gültigen Zug', () => {
  const f = fixture(); f.send(); f.match.roll(f.players[0].id, 6); f.send();
  for (let i = 0; i < 60; i++) { const active = f.game.players[f.game.turnIndex]; if (f.game.phase === 'roll') f.match.roll(active.id, 1); else f.match.move(active.id, f.game.legal[0]); }
  while (f.game.turnIndex !== 0 || f.game.phase !== 'roll') { const active = f.game.players[f.game.turnIndex]; if (f.game.phase === 'roll') f.match.roll(active.id, 1); else f.match.move(active.id, f.game.legal[0]); }
  const packet = f.match.snapshot(f.game, f.players[0].id); assert.ok(packet.eventFloor > 1); f.send(packet); f.flush();
  assert.equal(f.document.getElementById('roll').disabled, false); f.document.getElementById('roll').onclick(); assert.equal(f.sent.at(-1).type, 'roll');
  assert.equal(f.match.roll(f.players[0].id, 2).error, undefined); f.send(); f.flush();
});
test('reguläres Zielende startet das zentrale Finale einmal nach der Bewegung und sperrt alle Spielzüge', () => {
  const f = fixture(); f.game.players[0].tokens.forEach((token, i) => { token.progress = i === 3 ? 39 : 40 + i; }); f.send();
  f.match.roll(f.players[0].id, 4); f.send(); f.flush(); f.match.move(f.players[0].id, f.game.legal[0]); f.send();
  assert.equal(f.finales.length, 0); assert.equal(f.document.getElementById('result').hidden, true); f.flush();
  assert.equal(f.finales.length, 1); assert.equal(f.finales[0].container, f.document.getElementById('result')); assert.equal(f.document.getElementById('turn').hidden, true);
  assert.ok(f.document.getElementById('board').querySelectorAll('button').every(button => button.disabled)); assert.equal(f.document.querySelectorAll('.active-player').length, 0);
  for (const id of ['turn', 'roll-note', 'action-error']) { assert.equal(f.document.getElementById(id).textContent, ''); }
  f.send(); f.flush(); assert.equal(f.finales.length, 1);
});

test('eine Handlungsanzeige führt vom Wurf zur Figurenwahl; Würfe bleiben eine Sachinformation', () => {
  const f = fixture(); f.send();
  assert.equal(f.document.getElementById('turn').textContent, 'Würfeln');
  assert.equal(f.document.getElementById('roll-note').textContent, 'Würfe: 3');
  f.match.roll(f.players[0].id, 6); f.send();
  assert.equal(f.document.getElementById('roll-note').hidden, true);
  assert.equal(f.document.getElementById('roll').disabled, true);
  f.flush(); assert.equal(f.document.getElementById('turn').textContent, 'Leuchtenden Knuddel wählen');
  assert.equal(f.document.getElementById('roll-note').textContent, '');
});

test('fehlgeschlagener Aufgabenversand stellt die Bestätigung wieder frei', () => {
  const f = fixture(); f.send(); f.context.HogAergereTransport.resign = () => false;
  const resign = f.document.getElementById('resign'); resign.dispatch('click'); resign.dispatch('click');
  assert.equal(resign.disabled, false); assert.equal(f.document.getElementById('result').hidden, true);
  assert.equal(f.document.getElementById('action-error').hidden, false);
});
test('Aufgabe bleibt am Brett und die Lobby wird erst ausdrücklich angefordert', () => {
  const f = fixture(); f.send(); const resign = f.document.getElementById('resign'); resign.dispatch('click'); resign.dispatch('click');
  assert.equal(f.sent.at(-1).type, 'resign'); f.match.resign(f.players[0].id); f.send(); f.flush();
  assert.equal(f.document.getElementById('result').hidden, false); assert.equal(f.document.getElementById('resign').hidden, true); assert.equal(f.finales.length, 0);
  f.document.getElementById('replay').onclick(); assert.equal(f.sent.at(-1).type, 'replay');
});
test('Abbruch einer Viererpartie verleiht der ersten anderen Person kein falsches HOG-Finale', () => {
  const f = fixture(4); f.send(); f.match.resign(f.players[3].id); f.send(); f.flush();
  assert.equal(f.document.getElementById('result-title').textContent, 'Partie abgebrochen');
  assert.equal(f.document.getElementById('result').hidden, false); assert.equal(f.finales.length, 0);
  assert.equal(f.document.getElementById('roll').hidden, true); assert.equal(f.document.getElementById('turn').hidden, true);
});
test('Bewegungen pausieren im Hintergrund und landen in allen vier Sitzen auf der gleichen gemessenen Mulde', () => {
  const f = fixture(4); f.send(); const state = f.match.snapshot(f.game, f.players[0].id), piece = state.tokens[0]; let done = 0;
  f.context.HogAergereBoard.animate(f.document.getElementById('board'), state, { type: 'move', token: piece.id, from: -1, to: 0 }, () => done++);
  f.tick(); f.document.hidden = true; f.document.visibilityState = 'hidden'; f.document.dispatch('visibilitychange'); for (let i = 0; i < 20; i++) f.tick(); assert.equal(done, 0);
  f.document.hidden = false; f.document.visibilityState = 'visible'; f.document.dispatch('visibilitychange'); f.flush(); assert.equal(done, 1);
  for (const player of state.players) { const token = state.tokens.find(token => token.owner === player.id); const position = f.context.HogAergereGeometry.place(state, token, 0); assert.deepEqual(plain(position), plain(f.context.HogAergereGeometry.track[player.seat * 10])); }
});
