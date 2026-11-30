const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const { attach } = require('../../support/defeat-sound');
const root = path.resolve(__dirname, '../../../src/client');

function fixture(lifecycle = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelzehn/index.html'), 'utf8'));
  let receive, landed, fail; const timers = [];
  const context = { document, setTimeout: work => timers.push(work),
    HogKnuddelzehnRenderer: { present() {}, pending() {} },
    HogKnuddelzehnInteractions: { bind() {}, lock() {}, clear() {} },
    HogKnuddelzehnTransport: { onState(fn) { receive = fn; }, onError(fn) { fail=fn; }, connect() {} },
    HogDiceRoll: { show() {}, play(a,b,c,options) { landed = options.onSettled; } } };
  const sounds = attach(context, 'knuddelzehn', {lifecycle});
  vm.runInNewContext(fs.readFileSync(path.join(root, 'games/knuddelzehn/app/knuddelzehn-game.js'), 'utf8'), context);
  const state = { id: 'zehn-loss', phase: 'active', player: { id: 'a' }, players: [{ id: 'a' }, { id: 'b', nick: 'Bea' }], currentDice: [], securedDice: [], turnId: 'a', rollToken: '0' };
  return { state, sounds, error: value => fail(value), render: value => receive(value), land: () => landed(), flush() { while (timers.length) timers.shift()(); } };
}
test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{const f=fixture(true);f.render(f.state);f.flush();f.render({...f.state,phase:'finished',winnerId:'a'});assert.equal(f.sounds.wins.length,0);f.flush();assert.equal(f.sounds.wins.length,1);});

test('Start, Zug und Fehler folgen den sichtbaren Aktionen und bleiben stumm schaltbar', () => {
  const f=fixture(true),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length,start={...f.state,turn:'opponent'};
  f.render(start);f.flush();assert.equal(count('game-start'),1);
  f.render({...start,turn:'you',lastRoll:{token:'1',playerId:'b',values:[1,5],securedDice:[],colour:'blue'},rollToken:'1'});assert.equal(count('turn-notification'),0);
  f.land();f.flush();assert.equal(count('turn-notification'),1);f.error({message:'Ungültig'});assert.equal(count('action-error'),1);
  f.sounds.setEnabled(false);f.render({...start,id:'stumm'});f.flush();f.error({message:'Ungültig'});assert.equal(count('game-start'),1);assert.equal(count('action-error'),1);
});

test('Niederlagenton folgt dem bestätigten Ende nach dem letzten Risikowurf', () => {
  const f = fixture(); f.render(f.state); f.flush();
  const end = { ...f.state, phase: 'finished', winnerId: 'b', lastRoll: { token: '1', playerId: 'b', values: [1,5], securedDice: [], colour: 'blue' }, rollToken: '1' };
  f.render(end); assert.equal(f.sounds.length, 0); f.land(); f.flush(); f.render(end); assert.equal(f.sounds.length, 1);
});
test('Zwischenergebnis, fehlender Sieger und eigener Sieg bleiben still', () => {
  for (const extra of [{ phase: 'round-result' }, { winnerId: null }, { winnerId: 'a' }, { personalExit: true }]) {
    const f = fixture(); f.render({ ...f.state, phase: 'finished', winnerId: 'b', ...extra }); assert.equal(f.sounds.length, 0);
  }
});
