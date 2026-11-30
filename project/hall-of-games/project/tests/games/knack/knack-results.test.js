const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const client = path.resolve(__dirname, '../../../src/client/games/knack/app');
function scene() {
  const document = parsePage('<main><section class="table-zone"><div id="table"></div></section><button id="replay">Zur Lobby</button></main>');
  const context = { document, HogKnackCards: {asset: value => value, card: () => document.createElement('div')} }; context.window = context;
  vm.runInNewContext(fs.readFileSync(path.resolve(client, '../../../app/hog-board-result.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(client, 'knack-results.js'), 'utf8'), context);
  return {render: context.HogKnackResults.render, root: document.querySelector('.table-zone'), document};
}
function text(element) { return element.textContent; }
function state() { return {round: 4, phase: 'finished', winnerId: '2', players: [{id:'1',nick:'Alex',eliminated:true,lives:0},{id:'2',nick:'Sam',colour:'blue',lives:2}], result: {kind:'round',losers:['1']}, revealed:[{id:'1',nick:'Alex',value:10,hand:[{id:'H-10'}]},{id:'2',nick:'Sam',value:21,hand:[{id:'H-A'}]}]}; }
test('ein Tischereignis unterscheidet Gesamtsieger, Punkte und Ausscheiden', () => {
  const ui = scene(); ui.render(state());
  assert.equal(ui.root.querySelectorAll('.hog-board-result').length, 1);
  assert.equal(ui.document.getElementById('reveal').getAttribute('aria-label'), 'Partieergebnis');
  assert.match(text(ui.root), /Sam gewinnt!/); assert.match(text(ui.root), /10 Punkte/); assert.match(text(ui.root), /Ausgeschieden/);
});
test('Aufgabe zeigt den Grund und Gesamtsieger ohne erfundene Rundenwertung', () => {
  const ui = scene(), view = state(); view.result = {kind:'resign',actor:'1'}; view.revealed = [];
  ui.render(view); assert.match(text(ui.root), /Sam gewinnt!/); assert.match(text(ui.root), /Alex hat aufgegeben/); assert.doesNotMatch(text(ui.root), /Punkte|Rundenauswertung/);
});
test('Rundenverlust mit Schwimmen wird nicht als Gesamtsieg bezeichnet', () => {
  const ui = scene(), view = state(); view.phase = 'round-end'; view.winnerId = null; view.players[0].eliminated = false; view.players[0].swimming = true;
  ui.render(view); assert.match(text(ui.root), /Kein Leben mehr · schwimmt/); assert.doesNotMatch(text(ui.root), /gewinnt!/);
});
test('Zugdarstellung wartet Ankunft ab und verliert keine nachfolgenden Snapshots', () => {
  const timers = [], rendered = [], classes = new Set(), window = {};
  const game = {classList:{add: value => classes.add(value),remove: value => classes.delete(value),toggle: (value,on) => on ? classes.add(value) : classes.delete(value)}};
  vm.runInNewContext(fs.readFileSync(path.join(client,'knack-motion.js'),'utf8'),{window,document:{getElementById:()=>game},setTimeout: fn=>timers.push(fn)});
  const receive = window.HogKnackMotion.receive(view=>rendered.push(view.round));
  const first = {round:1,phase:'active',turnId:'1',table:[],player:{hand:[]}};
  receive(first); receive({...first, round:2}); receive({...first,round:3});
  assert.deepEqual(rendered,[1]); assert.ok(classes.has('moving'));
  timers.shift()(); assert.deepEqual(rendered,[1,2]); assert.ok(classes.has('arriving'));
  timers.shift()(); assert.ok(classes.has('moving'));
  timers.shift()(); timers.shift()(); assert.deepEqual(rendered,[1,2,3]); assert.equal(classes.size,0);
});


test('Schieben animiert keine unverändert liegenden Karten', () => {
  const timers=[], classes=new Set(), window={};
  const game={classList:{add:value=>classes.add(value),remove:value=>classes.delete(value),toggle:(value,on)=>on?classes.add(value):classes.delete(value)}};
  vm.runInNewContext(fs.readFileSync(path.join(client,'knack-motion.js'),'utf8'),{window,document:{getElementById:()=>game},setTimeout:fn=>timers.push(fn)});
  const receive=window.HogKnackMotion.receive(()=>{}), first={round:1,phase:'active',turnId:'1',table:[{id:'H-7'}],player:{hand:[{id:'S-7'}]}};
  receive(first); receive({...first,turnId:'2',action:{serial:1,type:'push'}});
  assert.ok(classes.has('moving')); assert.equal(classes.has('table-changing'),false); assert.equal(classes.has('hand-changing'),false);
});
