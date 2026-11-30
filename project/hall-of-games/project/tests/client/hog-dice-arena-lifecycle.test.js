const test = require('node:test');
const assert = require('node:assert/strict');
const { arenaFixture } = require('../support/dice-arena');

test('behält beim Resize den laufenden Wurf und meldet erst nach sichtbarer Ruhe fertig', () => {
  const f = arenaFixture(); let done = 0;
  f.window.HogDiceArena.roll({ board: f.board, values: [4, 6], onDone() { done++; } });
  f.advance(100); f.box.width = 0; f.dispatch('resize');
  assert.equal(f.document.body.querySelector('.hog-dice-layer').style.visibility, 'hidden');
  f.advance(4000); assert.equal(done, 0);
  f.box.width = 260; f.dispatch('resize');
  assert.equal(done, 0);
  f.advance(5000); assert.equal(done, 1);
  f.dispatch('resize'); f.window.HogDiceArena.clear(); assert.equal(done, 1);
});

test('pausiert im Hintergrund und zeigt nach Rückkehr den vollständigen Wurf vor der Freigabe', () => {
  const f = arenaFixture(); let done = 0;
  f.window.HogDiceArena.roll({ board: f.board, values: [3], onDone() { done++; } });
  f.advance(100); f.hidden(true); f.advance(10000);
  assert.equal(done, 0);
  f.hidden(false); f.advance(5000); assert.equal(done, 1);
});

test('führt die tatsächlichen Ladefolgen aller vier Arenaspiele mit echten 3D-Modellen und Abschluss aus', () => {
  for (const game of ['knuddelrennen', 'knuddel-aergere-dich-nicht', 'knuddelgans', 'knuddelleiter']) {
  const f = arenaFixture({ game }), events = []; let landedValues, landedLabels;
  f.window.HogDiceArena.roll({ board: f.board, values: [2, 5], colours: ['blue', 'yellow'],
    onLand(result) { events.push('land'); landedValues = Array.from(result.values);
      landedLabels = f.document.body.querySelectorAll('[role=img]').map(n => n.getAttribute('aria-label')); },
    onDone() { events.push('done'); } });
  f.advance(5000); assert.deepEqual(events, ['land', 'done']);
  assert.deepEqual(landedValues, [2, 5]); assert.deepEqual(landedLabels, ['Würfel 1: 2', 'Würfel 2: 5']);
  assert.equal(f.document.body.querySelectorAll('.hog-dice3d').length, 2);
  f.window.HogDiceArena.clear(); assert.equal(f.document.body.children.length, 0);
  assert.equal(f.frames.size, 0); assert.deepEqual(events, ['land', 'done']);
  }
});

test('meldet bei schnellen Folgewechseln und reduzierter Bewegung jeden Lauf genau einmal', async () => {
  for (const reduced of [false, true]) {
    const f = arenaFixture({ reduced }), counts = [0, 0, 0], promises = [];
    for (let i = 0; i < 3; i++) {
      promises.push(f.window.HogDiceArena.roll({ board: f.board, tray: f.element('div'), values: [i + 1, 6], onDone() { counts[i]++; } }));
      f.advance(40);
    }
    f.advance(5000); await Promise.all(promises);
    f.dispatch('resize'); f.window.HogDiceArena.finish(); f.advance(5000);
    assert.deepEqual(counts, [1, 1, 1]); assert.equal(f.document.body.children.length, 0); assert.equal(f.frames.size, 0);
  }
});

test('hält die öffentliche Zeitplanung für bestehende Brettspiel-Zugfolgen ein', () => {
  for (const count of [1, 2, 6, 8]) for (const collect of [false, true]) {
    const f = arenaFixture(); let done = 0;
    const api = f.window.HogDiceArena;
    api.roll({ board: f.board, tray: collect ? f.element('div') : null, values: Array.from({ length: count }, (_, i) => i % 6 + 1), onDone() { done++; } });
    f.advance(api.estimate(count, { collect }) + 50);
    assert.equal(done, 1, `${count} Würfel, collect=${collect}`); api.clear();
  }
});

test('setzt die Ergebnisleiste nach einer Hintergrundpause während des Einsammelns genau einmal fort', () => {
  const f = arenaFixture(), tray = f.element('div'); let done = 0;
  f.window.HogDiceArena.roll({ board: f.board, tray, values: [6, 4], onDone() { done++; } });
  f.advance(2300); f.hidden(true);
  f.box.width = 180; f.box.height = 90; f.dispatch('resize');
  const before = f.document.body.children.map(n => n.style.left);
  f.advance(10000); assert.equal(done, 0); assert.deepEqual(f.document.body.children.map(n => n.style.left), before);
  f.hidden(false); f.advance(2000); assert.equal(done, 1);
  assert.deepEqual(tray.querySelectorAll('[role=img]').map(n => n.getAttribute('aria-label')), ['Würfel 1: 6', 'Würfel 2: 4']);
});

test('verwendet bei einem gescrollten Brett ausschließlich den tatsächlich sichtbaren Ausschnitt', () => {
  const f = arenaFixture({ box: { left: -100, top: 0, width: 720, height: 600 } });
  const parent = f.element('div'); parent.getBoundingClientRect = () => ({ left: 0, top: 100, width: 390, height: 250 }); parent.appendChild(f.board);
  f.window.innerWidth = 390; f.window.innerHeight = 844; f.window.getComputedStyle = () => ({ overflowX: 'auto', overflowY: 'auto' });
  const box = f.window.HogDiceArenaLayout.measure(f.board, { x: 0, y: 0, w: 1, h: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(box)), { left: 0, top: 100, width: 390, height: 250 });
});

test('verkürzt Symbolwürfe über integrierte Physikzeit und erhält alle Ergebnisse beim Einsammeln', () => {
  const f=arenaFixture({game:'knuddelnetz',box:{width:350,height:72}}),tray=f.element('div');let done=0;
  f.window.HogDiceArena.registerSet('netz',{basePath:'assets/dice/',prefix:'route-',colours:['white','red'],fallback:'white'});
  f.window.HogDiceArena.roll({board:f.board,tray,values:[1,2,3,6],colours:['white','white','white','red'],set:'netz',speed:6,throwMs:300,staggerMs:10,holdMs:80,collectMs:140,collectStaggerMs:20,onDone(){done++;}});
  f.advance(650);assert.equal(done,1);assert.equal(tray._hogDiceTrayModels.length,4);assert.deepEqual(Array.from(tray._hogDiceTrayModels,model=>model.getTopFace()),[1,2,3,6]);
  f.window.HogDiceArena.clear();assert.equal(done,1);
});
