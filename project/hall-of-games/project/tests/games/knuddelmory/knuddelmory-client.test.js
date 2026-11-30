const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');

function fixture(withSound = false) {
  const root = path.resolve(__dirname, '../../../src/client/games/knuddelmory');
  const document = parsePage(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
  let render;
  const context = { document, setInterval() {}, HogResignConfirmation: { attach() {} },
    HogMemoryTransport: { onState(fn) { render = fn; }, onError() {}, connect() {} } };
  context.window = context;
  const timers = [], sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelmory', withSound) : [];
  context.setTimeout = (work, delay) => timers.push({ work, delay });
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/knuddelmory-game.js'), 'utf8'), context);
  return { sounds, timers, render, document, el: id => document.getElementById(id) };
}

test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{const f=fixture({lifecycle:true}),end={id:'solo-win',phase:'finished',solo:true,cards:[],size:'small',player:{nick:'Anna',score:8,moves:12},opponent:null,seconds:89,result:{seconds:89}};f.render(end);assert.equal(f.sounds.wins.length,0);f.timers.shift().work();assert.equal(f.sounds.wins.length,1);});

test('Mischen und Umdrehen nutzen die ausgewählten Kartentöne und respektieren das Stummschalten', () => {
  const f = fixture({ lifecycle: true }), count = name => f.sounds.all.filter(url => url.includes('hog-' + name + '.wav')).length;
  const start = { id: 'memory-audio', phase: 'active', solo: false, turn: 'you', size: 'small', player: { nick: 'Anna', score: 0, moves: 0 }, opponent: { nick: 'Bea', score: 0 }, cards: [{ index: 0, state: 'back' }, { index: 1, state: 'back' }] };
  f.render(start); f.render(start); assert.equal(count('card-shuffle'), 1);
  const open = { ...start, cards: [{ index: 0, state: 'open' }, start.cards[1]] }; f.render(open); assert.equal(count('card-play'), 0); f.timers.shift().work(); assert.equal(count('card-play'), 1);
  f.sounds.setEnabled(false); f.render(start); f.sounds.setEnabled(true); f.timers.shift().work(); assert.equal(count('card-play'), 1);
});

test('nur die persönliche Duellniederlage klingt nach dem Kartenflip', () => {
  const end = { id: 'memory-loss', phase: 'finished', winner: 'opponent', solo: false, cards: [], size: 'small', player: { nick: 'Anna', score: 2 }, opponent: { nick: 'Bea', score: 6 } };
  const f = fixture(true); f.render(end); assert.equal(f.sounds.length, 0); assert.equal(f.timers[0].delay, 460);
  f.timers.shift().work(); f.render(end); f.timers.shift().work(); assert.equal(f.sounds.length, 1);
  for (const extra of [{ draw: true }, { solo: true, abandoned: true }, { winner: 'you' }, { restore: true }]) {
    const other = fixture(true); other.render({ ...end, ...extra }); other.timers.forEach(timer => timer.work()); assert.equal(other.sounds.length, 0);
  }
});

test('zeigt den regulären Solo-Abschluss auch ohne Gegner vollständig und sperrt die Partie', () => {
  const f = fixture();
  f.render({ id: 'solo', phase: 'finished', solo: true, cards: [], size: 'small',
    player: { nick: 'Anna', score: 8, moves: 12 }, opponent: null, seconds: 89, result: { seconds: 89 } });
  assert.equal(f.el('result').textContent, 'Geschafft in 12 Zügen · 89 Sekunden');
  assert.equal(f.el('resign').hidden, true);
  assert.equal(f.el('play-again').hidden, false);
  assert.equal(f.el('opponent-panel').hidden, true);
  assert.equal(f.el('solo-time').textContent, '89 Sekunden');
  assert.equal(f.el('turn').textContent, '');
  assert.equal(f.document.querySelector('.memory-status').hidden, true);
});

test('schließt eine aufgegebene Solo-Partie ohne erfundenen Gegner ab', () => {
  const f = fixture();
  f.render({ id: 'solo', phase: 'finished', solo: true, abandoned: true, cards: [],
    player: { nick: 'Anna', score: 1, moves: 3 }, opponent: null, seconds: 20, result: { seconds: 20 } });
  assert.equal(f.el('result').textContent, 'Alleinpartie beendet · 3 Züge');
  assert.equal(f.el('clock').hidden, true);
  assert.equal(f.el('resign').hidden, true);
  assert.equal(f.el('play-again').hidden, false);
});
