const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const { attach } = require('../../support/defeat-sound');
const root = path.resolve(__dirname, '../../../src/client');

async function settle() { for (let i = 0; i < 8; i++) await Promise.resolve(); }
function fixture(lifecycle = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelkreuz/index.html'), 'utf8'));
  let receive, landed, fail;
  const context = { document, Promise, setInterval() {}, HogResignConfirmation: { attach() {} },
    HogCrossSheet: { render() {}, navigation() {} }, HogCrossResults: { render() {} },
    HogCrossDice: { update: () => new Promise(resolve => { landed = resolve; }) },
    HogCrossTransport: { onState(fn) { receive = fn; }, onError(fn) { fail=fn; }, connect() {} } };
  const sounds = attach(context, 'knuddelkreuz', {lifecycle});
  vm.runInNewContext(fs.readFileSync(path.join(root, 'games/knuddelkreuz/app/knuddelkreuz-game.js'), 'utf8'), context);
  const state = { id: 'kreuz-loss', phase: 'roll', player: { id: 'a' }, players: [{ id: 'a' }, { id: 'b' }], turn: 'you' };
  return { state, sounds, error: value => fail(value), render: value => receive(value), async land() { landed(); await settle(); } };
}
test('Persönliche weiße Entscheidungen melden den eigenen Zug nach der Landung; stumm bleibt still', async () => {
  const f=fixture(true),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length,start={...f.state,turn:'opponent'};
  f.render(start);await f.land();assert.equal(count('game-start'),1);
  f.render({...start,phase:'white',canRespondWhite:true});assert.equal(count('turn-notification'),0);await f.land();assert.equal(count('turn-notification'),1);
  f.error({message:'Ungültig'});assert.equal(count('action-error'),1);f.sounds.setEnabled(false);
  f.render({...start,id:'stumm'});await f.land();f.error({message:'Ungültig'});assert.equal(count('game-start'),1);assert.equal(count('action-error'),1);
});

test('Wertung wird nach der Würfellandung persönlich ausgewertet, auch ohne Siegeffekt', async () => {
  const f = fixture(); f.render(f.state); await f.land();
  const end = { ...f.state, phase: 'finished', ranking: [{ id: 'a', score: 10 }, { id: 'b', score: 20 }] };
  f.render(end); assert.equal(f.sounds.length, 0); await f.land(); f.render(end); assert.equal(f.sounds.length, 1);
});
test('geteilte erste Plätze bleiben nach der Landung still', async () => {
  const f = fixture(); f.render({ ...f.state, phase: 'finished', ranking: [{ id: 'a', score: 20 }, { id: 'b', score: 20 }] }); await f.land(); assert.equal(f.sounds.length, 0);
});
