const test = require('node:test'), assert = require('node:assert/strict');
const { fixture } = require('./leiter-client-fixture'), { plain } = require('./leiter-fixture');

test('Bewegungstöne folgen der Landung und respektieren die gemeinsame Stummschaltung',()=>{
  const count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  const f=fixture(2,{lifecycle:true});f.send();assert.equal(count('game-start'),1);
  f.match.roll(f.players[0].id,1);f.send();assert.equal(count('piece-place'),0);f.flush();assert.ok(count('piece-place')>0);
  f.sounds.setEnabled(false);const before=f.sounds.all.length;f.match.roll(f.players[1].id,2);f.send();f.flush();f.error('Abgewiesen');assert.equal(f.sounds.all.length,before);
});

test('Niederlagenton folgt dem gegnerischen Zieleinlauf genau einmal', () => {
  const f = fixture(2, true); f.game.turnIndex = 1; f.game.players[1].position = 99; f.send();
  assert.equal(f.match.roll(f.players[1].id, 1).error, undefined); f.send(); assert.equal(f.sounds.length, 0);
  f.flush(); f.send(); f.flush(); assert.equal(f.sounds.length, 1); assert.equal(f.finales.length, 0);
});

test('gibt nach einem abgewiesenen Wurf den ausdrücklichen neuen Versuch frei', () => {
  const f = fixture(); f.send(); const roll = f.document.getElementById('roll'); roll.onclick(); assert.equal(roll.disabled, true);
  f.error('Wurf abgewiesen'); assert.equal(roll.disabled, false); assert.equal(f.document.getElementById('turn').hidden, true); f.tick(300); assert.equal(f.document.getElementById('action-error').textContent, 'Wurf abgewiesen'); roll.onclick(); assert.deepEqual(f.sent, ['roll', 'roll']);
});

test('unterbricht bei gleicher Wiederaufnahme weder Wurf noch anschließende Leiter', () => {
  const f = fixture(); f.send(); f.match.roll(f.players[0].id, 3); const packet = f.match.snapshot(f.game, f.players[0].id); f.send(packet);
  const clears = f.clears(); f.send({ ...plain(packet), restore: true }); assert.equal(f.clears(), clears);
  f.flush(); assert.equal(f.game.players[0].position, 22); assert.equal(f.document.getElementById('roll').disabled, true);
  f.match.roll(f.players[1].id, 2); f.send(); f.flush(); assert.equal(f.document.getElementById('roll').disabled, false);
});

test('zeigt nach eigenem Zieleinlauf genau einmal das gemeinsame Finale innerhalb der Brettszene', () => {
  const f = fixture(); f.game.players[0].position = 99; f.send(); f.match.roll(f.players[0].id, 1); f.send();
  assert.equal(f.finales.length, 0); f.flush(); assert.equal(f.finales.length, 1); assert.ok(f.document.getElementById('result'));
  assert.equal(f.finales[0].container, f.document.getElementById('result')); f.send(); f.flush(); assert.equal(f.finales.length, 1);
});

test('hält die eigene Aufgabe bei weiterlaufender Runde als einzige Brettszene mit Lobbyaktion', () => {
  const f = fixture(4); f.send(); f.match.resign(f.players[0].id); f.send(); f.flush();
  const scene = f.document.getElementById('result'); assert.ok(scene, 'Eigene Brett-Ergebnisszene fehlt.'); assert.equal(scene.hidden, false);
  assert.equal(f.document.getElementById('result-title').textContent, 'Du hast aufgegeben'); assert.equal(f.document.getElementById('controls').hidden, true); assert.match(f.document.getElementById('result-figure').src,/knuddel-red\.png/);
  assert.equal(f.finales.length, 0); f.match.roll(f.game.players[f.game.turnIndex].id, 2); f.send(); f.flush(); assert.equal(scene.hidden, false);
  f.document.getElementById('replay').onclick(); assert.equal(f.sent.at(-1), 'replay');
});

test('spielt drei eigene Züge, korrekte Ereignisfarben und eine Leiter vollständig aus', () => {
  const f=fixture();f.send();
  for(const [die,target] of [[3,22],[2,24],[1,25]]) {
    assert.equal(f.document.getElementById('roll').disabled,false);assert.ok(!f.match.roll(f.players[0].id,die).error);f.send();f.flush();assert.equal(f.game.players[0].position,target);
    assert.ok(!f.match.roll(f.players[1].id,2).error);f.send();f.flush();
  }
  assert.deepEqual(f.rolls.map(roll=>roll.colours),['red','yellow','red','yellow','red','yellow']);
});

test('holt nach mehr als zwölf ausgelassenen Ereignissen auf und erlaubt danach einen echten Folgezug', () => {
  const f=fixture();f.send();f.match.roll(f.players[0].id,3);f.send();
  for(let count=0;count<16;count++)assert.ok(!f.match.roll(f.game.players[f.game.turnIndex].id,1).error);
  while(f.game.turnIndex!==0)assert.ok(!f.match.roll(f.game.players[f.game.turnIndex].id,1).error);
  const packet=f.match.snapshot(f.game,f.players[0].id);assert.ok(packet.eventFloor>12);f.send(packet);f.flush();
  assert.equal(f.document.getElementById('roll').disabled,false);f.document.getElementById('roll').onclick();assert.equal(f.sent.at(-1),'roll');
  assert.ok(!f.match.roll(f.players[0].id,2).error);f.send();f.flush();assert.equal(f.document.getElementById('roll').disabled,true);
});

test('pausiert jede der acht tatsächlichen Routen im Hintergrund und landet auf dem passenden belegten Feld', () => {
  const setup=fixture(),routes=setup.board.routes();
  for(const route of routes) {
    const f=fixture(4);f.game.players[0].position=route.from;f.game.players[1].position=route.to;f.game.players[2].position=route.to;f.send();
    const board=f.document.getElementById('board'),state=f.match.snapshot(f.game,f.players[0].id),event={...route,player:f.players[0].id};let done=0;
    f.context.HogLeiterBoard.animate(board,state,event,()=>done++);f.tick();f.tick();
    const token=board.querySelector('[data-player-id="'+event.player+'"]'),before=[token.style.left,token.style.top];
    f.document.hidden=true;f.document.visibilityState='hidden';f.document.dispatch('visibilitychange');for(let index=0;index<80;index++)f.tick();
    assert.equal(done,0);assert.deepEqual([token.style.left,token.style.top],before);
    f.document.hidden=false;f.document.visibilityState='visible';f.document.dispatch('visibilitychange');f.flush();
    assert.equal(done,1);const target=f.context.HogLeiterBoard.destination(state,event);assert.equal(parseFloat(token.style.left),target.x);assert.equal(parseFloat(token.style.top),target.y);
  }
});

test('führt die bewegte Figur bei geringer Höhe automatisch in den sichtbaren Brettausschnitt', () => {
  const f=fixture(),viewport=f.document.getElementById('board-viewport'),board=f.document.getElementById('board');
  viewport.clientWidth=360;viewport.clientHeight=160;viewport.scrollLeft=0;viewport.scrollTop=0;f.send();
  f.match.roll(f.players[0].id,1);f.send();f.flush();
  const token=board.querySelector('[data-player-id="'+f.players[0].id+'"]'),y=parseFloat(token.style.top)*parseFloat(board.style.height)/100;
  assert.ok(y>=viewport.scrollTop && y<=viewport.scrollTop+viewport.clientHeight,'Die Animation darf nicht außerhalb des sichtbaren Brettausschnitts ablaufen.');
});

test('beginnt ohne dauerhaften Regeltext und entfernt Zughinweise beim Abschluss', () => {
  const f=fixture(); f.send(); assert.equal(f.document.getElementById('notice').textContent, '');
  f.match.resign(f.players[0].id); f.send(); f.flush();
  for (const id of ['turn','notice','action-error']) assert.equal(f.document.getElementById(id).textContent, '');
});
