const test = require('node:test'), assert = require('node:assert/strict');
const { fixture } = require('./gans-client-fixture'), { plain } = require('./gans-fixture');

test('Bewegungstöne folgen der Landung und respektieren die gemeinsame Stummschaltung',()=>{
  const count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  const f=fixture(2,{lifecycle:true});f.send();assert.equal(count('game-start'),1);
  f.match.roll(f.players[0].id,[1,1]);f.send();assert.equal(count('piece-place'),0);f.flush();assert.ok(count('piece-place')>0);
  f.sounds.setEnabled(false);const before=f.sounds.all.length;f.match.roll(f.players[1].id,[1,2]);f.send();f.flush();f.error('Abgewiesen');assert.equal(f.sounds.all.length,before);
});

test('Niederlagenton folgt dem gegnerischen Zieleinlauf genau einmal', () => {
  const f = fixture(2, true); f.game.turnIndex = 1; f.game.players[1].position = 60; f.game.players[1].firstRoll = false; f.send();
  assert.equal(f.match.roll(f.players[1].id, [1, 2]).error, undefined); f.send(); assert.equal(f.sounds.length, 0);
  f.flush(); f.send(); f.flush(); assert.equal(f.sounds.length, 1); assert.equal(f.finales.length, 0);
});

test('gibt einen abgewiesenen Wurf für einen ausdrücklichen neuen Versuch wieder frei', () => {
  const f = fixture(); f.send(); const roll = f.document.getElementById('roll'); roll.onclick(); assert.equal(roll.disabled, true);
  f.error('Wurf abgewiesen'); assert.equal(roll.disabled, false); assert.equal(f.document.getElementById('turn').hidden, true); f.tick(300); assert.equal(f.document.getElementById('action-error').textContent, 'Wurf abgewiesen'); roll.onclick(); assert.deepEqual(f.sent, ['roll', 'roll']);
});

test('unterbricht einen Wurf bei gleicher Wiederaufnahme nicht und gibt die vollständige Gans-Kette frei', () => {
  const f = fixture(); f.send(); f.match.roll(f.players[0].id, [2, 3]); const packet = f.match.snapshot(f.game, f.players[0].id); f.send(packet);
  const clears = f.clears(); f.send({ ...plain(packet), restore: true }); assert.equal(f.clears(), clears);
  f.flush(); assert.equal(f.game.players[0].position, 10); assert.equal(f.document.getElementById('roll').disabled, false);
});

test('zeigt nach der letzten Zielbewegung genau ein gemeinsames Finale im Brett', () => {
  const f = fixture(); f.game.players[0].position = 60; f.game.players[0].firstRoll = false; f.send();
  f.match.roll(f.players[0].id, [1, 2]); f.send(); assert.equal(f.finales.length, 0); f.flush();
  assert.equal(f.finales.length, 1); assert.equal(f.finales[0].container, f.document.getElementById('result'));
  f.send(); f.flush(); assert.equal(f.finales.length, 1);
});

test('spielt drei vollständige eigene Gans-Folgen und erhält die Farbe der jeweiligen Ereignisperson', () => {
  const f = fixture(); f.send();
  for (const [dice, position] of [[[2, 3], 10], [[2, 2], 18], [[2, 3], 28]]) {
    assert.ok(!f.match.roll(f.players[0].id, dice).error); f.send(); f.flush();
    assert.equal(f.game.players[0].position, position); assert.equal(f.document.getElementById('roll').disabled, false);
  }
  f.match.roll(f.players[0].id, [1, 1]); f.send();
  f.match.roll(f.players[1].id, [1, 2]); f.send(); f.flush();
  assert.deepEqual(f.rolls.slice(-2).map(roll => roll.colours), ['red', 'yellow']);
});

test('holt verlorene Zwischenzüge nach der laufenden Animation auf und erlaubt einen weiteren echten Wurf', () => {
  const f = fixture(); f.send(); f.match.roll(f.players[0].id, [2, 3]); f.send();
  for (let i = 0; i < 50; i++) {
    if (f.game.phase === 'finished') break;
    const active = f.game.players[f.game.turnIndex]; assert.ok(!f.match.roll(active.id, [1, 1]).error);
  }
  let guard = 0;
  while (f.game.phase !== 'finished' && f.game.turnIndex !== 0 && guard++ < 20) f.match.roll(f.game.players[f.game.turnIndex].id, [1, 2]);
  assert.notEqual(f.game.phase, 'finished');
  const packet = f.match.snapshot(f.game, f.players[0].id); assert.ok(packet.eventFloor > 12); f.send(packet); f.flush();
  assert.equal(f.document.getElementById('roll').disabled, false); f.document.getElementById('roll').onclick(); assert.equal(f.sent.at(-1), 'roll');
  assert.ok(!f.match.roll(f.players[0].id, [1, 2]).error); f.send(); f.flush();
});

test('pausiert die echte Rückprallbewegung im Hintergrund und besucht sichtbar Feld 63 vor dem Rückweg', () => {
  const f = fixture(); f.game.players[0].position = 61; f.send(); const board = f.document.getElementById('board'); let done = 0;
  f.context.HogGansBoard.animate(board, f.match.snapshot(f.game, f.players[0].id), { type: 'move', player: f.players[0].id, from: 61, to: 56, via: 63 }, () => done++);
  f.tick(50); const token = board.querySelector('[data-player-id="' + f.players[0].id + '"]'), before = [token.style.left, token.style.top];
  f.document.hidden = true; f.document.visibilityState = 'hidden'; f.document.dispatch('visibilitychange');
  for (let i = 0; i < 100; i++) f.tick(50); assert.equal(done, 0); assert.deepEqual([token.style.left, token.style.top], before);
  f.document.hidden = false; f.document.visibilityState = 'visible'; f.document.dispatch('visibilitychange');
  const goal = f.context.HogGansBoard.point(63); let visited = false;
  for (let i = 0; i < 300 && !done; i++) { f.tick(20); visited ||= Math.abs(parseFloat(token.style.left) - goal.x) < .001 && Math.abs(parseFloat(token.style.top) - goal.y) < .001; }
  assert.equal(done, 1); assert.ok(visited); const target = f.context.HogGansMotion.point(56); assert.equal(parseFloat(token.style.left), target.x); assert.equal(parseFloat(token.style.top), target.y);
});

test('hält die eigene Aufgabe zu viert sichtbar, während andere weiterziehen, und erfindet keinen Sieg', () => {
  const f = fixture(4); f.game.players[1].position = 52; f.send(); const resign = f.document.getElementById('resign'); resign.dispatch('click'); resign.dispatch('click');
  assert.equal(f.sent.at(-1), 'resign'); f.match.resign(f.players[0].id); f.send(); f.flush();
  assert.equal(f.document.getElementById('result').hidden, false); assert.equal(f.document.getElementById('result-title').textContent, 'Du hast aufgegeben');
  assert.equal(f.document.getElementById('turn').hidden, true); assert.equal(f.document.getElementById('roll').hidden, true); assert.equal(f.finales.length, 0);
  assert.equal(f.document.getElementById('controls').hidden, true); assert.doesNotMatch(f.document.getElementById('players').textContent, /wartet|setzt aus/);
  assert.ok(!f.match.roll(f.game.players[f.game.turnIndex].id, [1, 2]).error); f.send(); f.flush(); assert.equal(f.document.getElementById('result').hidden, false); assert.equal(f.finales.length, 0);
  f.document.getElementById('replay').onclick(); assert.equal(f.sent.at(-1), 'replay');
});

test('beginnt ohne dauerhaften Regeltext und entfernt Zughinweise beim Abschluss', () => {
  const f=fixture(); f.send(); assert.equal(f.document.getElementById('notice').textContent, '');
  f.match.resign(f.players[0].id); f.send(); f.flush();
  for (const id of ['turn','notice','action-error']) assert.equal(f.document.getElementById(id).textContent, '');
});

test('führt eine Gans-Folge bei geringer Höhe in den sichtbaren Ausschnitt', () => {
  const f=fixture(),viewport=f.document.getElementById('board-viewport'),board=f.document.getElementById('board');
  viewport.clientWidth=360;viewport.clientHeight=160;viewport.scrollLeft=0;viewport.scrollTop=0;f.send();
  f.match.roll(f.players[0].id,[2,3]);f.send();f.flush();
  const token=board.querySelector('[data-player-id="'+f.players[0].id+'"]'),y=parseFloat(token.style.top)*parseFloat(board.style.height)/100;
  assert.ok(y>=viewport.scrollTop && y<=viewport.scrollTop+viewport.clientHeight);
});
