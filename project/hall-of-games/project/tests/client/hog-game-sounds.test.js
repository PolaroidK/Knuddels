const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  let now = 1000, serial = 0;
  const timers = new Map(), handlers = {}, played = []; let enabledListener, generation=0, enabled=true;
  const wins=[];
  const document = { hidden: false, body: { getAttribute: () => 'dame' }, addEventListener: (type, fn) => { handlers[type] = fn; } };
  const window = { HogVictorySound:{play(options){if(options.sound){wins.push(options);}return null;}}, HogSound: { enabled:()=>enabled,generation:()=>generation,preload() {}, onEnabledChange(fn) { enabledListener = fn; return () => {}; }, play: (name, options) => played.push({ name, options, at: now }) },
    setTimeout: (fn, delay) => { timers.set(++serial, { fn, time: now + delay }); return serial; },
    clearTimeout: id => timers.delete(id), addEventListener: (type, fn) => { handlers[type] = fn; } };
  const context = { window, document, Date: { now: () => now } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/hog-game-sounds.js'), 'utf8'), context);
  function advance(ms) {
    const until = now + ms;
    while (true) {
      const next = [...timers.entries()].filter(([, timer]) => timer.time <= until).sort((a, b) => a[1].time - b[1].time)[0];
      if (!next) { break; }
      now = next[1].time; timers.delete(next[0]); next[1].fn();
    }
    now = until;
  }
  return { wins, mute: () => {enabled=false;generation++;enabledListener(false);},unmute:()=>{enabled=true;enabledListener(true);}, create: window.HogGameSounds.create, played, handlers, document, timers, advance };
}
const active = extra => ({ id: 'd-123', active: true, myTurn: false, deadline: 16000, ...extra });

test('Start und Zugübergabe folgen sichtbaren Zustandswechseln, auch ohne Zeitlimit', () => {
  const env = setup(), audio = env.create();
  audio.update(active()); audio.update(active());
  assert.deepEqual(env.played.map(entry => entry.name), ['game-start']);
  audio.update(active({ myTurn: true, deadline: 0 })); audio.update(active({ myTurn: true, deadline: 0 }));
  audio.update(active({ myTurn: false, deadline: 0 })); audio.update(active({ myTurn: true, deadline: 0 }));
  assert.deepEqual(env.played.map(entry => entry.name), ['game-start', 'turn-notification', 'turn-notification']);
  assert.equal(env.timers.size, 0);
});

test('Zeitwarnung erscheint einmal fünf Sekunden vor dem eigenen Zugende', () => {
  const env = setup(), audio = env.create();
  audio.update(active({ myTurn: true })); env.advance(9999);
  assert.equal(env.played.filter(entry => entry.name === 'time-warning').length, 0);
  env.advance(1);
  assert.equal(env.played.filter(entry => entry.name === 'time-warning').length, 1);
  assert.equal(env.played.at(-1).at, 11000);
  audio.update(active({ myTurn: true })); env.advance(0);
  assert.equal(env.played.filter(entry => entry.name === 'time-warning').length, 1);
  env.advance(6000); audio.update(active({ myTurn: true }));
  assert.equal(env.timers.size, 0);
});

test('Animation, Gegnerzug, Ende, Verlassen und verborgenes Fenster verwerfen ausstehende Warnungen', () => {
  for (const change of [audio => audio.pause(), audio => audio.update(active()), audio => audio.update(active({ active: false })), (audio, env) => env.handlers.pagehide(), (audio, env) => { env.document.hidden = true; env.handlers.visibilitychange(); }]) {
    const env = setup(), audio = env.create(); audio.update(active({ myTurn: true }));
    change(audio, env); env.advance(20000);
    assert.equal(env.played.filter(entry => entry.name === 'time-warning').length, 0);
  }
});

test('Wiederherstellung spielt keinen Start und ein verborgener Zug warnt erst bei sichtbarer Rückkehr', () => {
  const env = setup(), audio = env.create({ startSound: 'card-shuffle' });
  audio.update(active({ restored: true })); assert.equal(env.played.length, 0);
  audio.update(active({ id: 'new', myTurn: true })); assert.equal(env.played[0].name, 'card-shuffle');
  env.document.hidden = true; env.handlers.visibilitychange(); env.advance(11000);
  env.document.hidden = false; env.handlers.visibilitychange(); env.advance(0);
  assert.equal(env.played.at(-1).name, 'time-warning');
  audio.destroy(); audio.update(active({ id: 'later' })); assert.equal(env.timers.size, 0);
});

test('Niederlage erklingt einmal nach dem sichtbaren Ende, nicht bei Sieg, Unentschieden oder Abbruch', () => {
  const env = setup(), audio = env.create();
  audio.update(active());
  audio.update(active({ active: false, outcome: 'lost' }));
  audio.update(active({ active: false, outcome: 'lost' }));
  assert.equal(env.played.filter(entry => entry.name === 'defeat').length, 1);
  for (const outcome of ['won', 'draw', 'abandoned', undefined]) {
    audio.update(active({ id: String(outcome), active: false, outcome }));
  }
  audio.update(active({ id: 'restored', active: false, outcome: 'lost', restored: true }));
  assert.equal(env.played.filter(entry => entry.name === 'defeat').length, 1);
  assert.equal(env.timers.size, 0);
});

test('eine aus dem Browser-Zwischenspeicher zurückkehrende Spielansicht bleibt verwendbar', () => {
  const env = setup(), audio = env.create();
  audio.update(active({ myTurn: true })); env.handlers.pagehide({ persisted: true });
  assert.equal(env.timers.size, 0);
  env.advance(1000); env.handlers.pageshow();
  assert.equal(env.timers.size, 1);
  audio.update(active({ myTurn: false })); audio.update(active({ myTurn: true }));
  assert.equal(env.played.at(-1).name, 'turn-notification');
});

test('Abschalten verwirft die ausstehende Zeitwarnung; Fehler sind nur während aktiver Partien vertont', () => {
  const f = setup(), sounds = f.create(); sounds.update(active({ myTurn: true }));
  assert.equal(sounds.error(), true); f.mute(); assert.equal(f.timers.size, 0); f.advance(20000);
  assert.equal(f.played.some(entry => entry.name === 'time-warning'), false);
  sounds.update(active({ active: false })); assert.equal(sounds.error(), false);
});

test('Während einer Animation ausgeschaltete Töne holen beim Einschalten weder Zug noch Warnung nach',()=>{
  const f=setup(),sounds=f.create();sounds.update(active());sounds.pause();f.mute();f.unmute();sounds.update(active({myTurn:true}));
  f.advance(11000);assert.deepEqual(f.played.map(entry=>entry.name),['game-start']);
});

test('Ein persönlicher Sieg verwendet den vorhandenen Siegklang genau einmal und beachtet die Stummschaltung',()=>{
  const f=setup(),sounds=f.create();sounds.update(active());sounds.update(active({active:false,outcome:'won'}));sounds.update(active({active:false,outcome:'won'}));assert.equal(f.wins.length,1);
  for(const extra of [{id:'tie',outcome:''},{id:'restore',outcome:'won',restored:true}])sounds.update(active({active:false,...extra}));assert.equal(f.wins.length,1);
  f.mute();sounds.update(active({id:'muted',active:false,outcome:'won'}));f.unmute();sounds.update(active({id:'muted',active:false,outcome:'won'}));assert.equal(f.wins.length,1);
});

test('still übernommene Zustände holen weder Start noch eine alte Zugbenachrichtigung nach', () => {
  const f = setup(), sounds = f.create(); sounds.update(active()); sounds.update(active({ myTurn: true, restored: true })); sounds.update(active({ myTurn: true }));
  assert.deepEqual(f.played.map(entry => entry.name), ['game-start']);
  sounds.update(active()); sounds.update(active({ myTurn: true })); assert.equal(f.played.at(-1).name, 'turn-notification');
});
