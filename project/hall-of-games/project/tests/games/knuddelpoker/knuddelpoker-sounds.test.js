const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const { attach } = require('../../support/defeat-sound');
const root = path.resolve(__dirname, '../../../src/client');

function fixture(lifecycle = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelpoker/index.html'), 'utf8'));
  let receive, landed, fail;
  const context = { document, HogKnuddelpokerScoreboard: { render() {} }, HogKnuddelpokerResult: { render() {} },
    HogKnuddelpokerInteractions: { create: () => ({ selected: () => [], setState() {}, unlock() {} }) },
    HogKnuddelpokerTransport: { onState(fn) { receive = fn; }, onError(fn) { fail=fn; }, connect() {} },
    HogPlayerDiceColours: { activate() {} }, HogDiceRoll: { show() {}, play(a,b,c,options) { landed = options.onSettled; } } };
  const sounds = attach(context, 'knuddelpoker', {lifecycle});
  for (const name of ['renderer', 'game']) vm.runInNewContext(fs.readFileSync(path.join(root, 'games/knuddelpoker/app/knuddelpoker-' + name + '.js'), 'utf8'), context);
  const state = { id: 'poker-loss', phase: 'active', player: { id: 'a' }, players: [{ id: 'a' }, { id: 'b' }], currentDice: [], rollToken: '0', rolls: 0, turnId: 'a', turnColour: 'red' };
  return { state, sounds, error: value => fail(value), render: value => receive(value), land: () => landed() };
}
test('Start und eigener Zug erklingen erst im ruhenden Tischzustand und lassen sich stummschalten', () => {
  const f=fixture(true),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length,start={...f.state,turn:'opponent'};
  f.render(start);assert.equal(count('game-start'),1);
  f.render({...start,turn:'you',currentDice:[1,2,3,4,5],rollToken:'1'});assert.equal(count('turn-notification'),0);
  f.land();assert.equal(count('turn-notification'),1);f.error({message:'Ungültig'});assert.equal(count('action-error'),1);
  f.sounds.setEnabled(false);f.render({...start,id:'stumm'});f.error({message:'Ungültig'});assert.equal(count('game-start'),1);assert.equal(count('action-error'),1);
});

test('Niederlage wartet auch bei einem direkt entscheidenden Wurf auf die Landung', () => {
  const f = fixture(); f.render(f.state);
  const end = { ...f.state, phase: 'finished', currentDice: [1,2,3,4,5], rollToken: '1', ranking: [{ id: 'b', total: 20 }, { id: 'a', total: 10 }] };
  f.render(end); assert.equal(f.sounds.length, 0); f.land(); f.render(end); assert.equal(f.sounds.length, 1);
});
test('Rundenergebnis und geteilte Spitze lösen keine persönliche Niederlage aus', () => {
  for (const extra of [{ phase: 'round-result' }, { ranking: [{ id: 'a', total: 20 }, { id: 'b', total: 20 }] }, { personalExit: true }]) {
    const f = fixture(); f.render({ ...f.state, phase: 'finished', ranking: [{ id: 'b', total: 20 }, { id: 'a', total: 10 }], ...extra }); assert.equal(f.sounds.length, 0);
  }
});
