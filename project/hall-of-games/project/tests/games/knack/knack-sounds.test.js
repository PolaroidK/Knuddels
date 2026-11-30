const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom'), { attach } = require('../../support/defeat-sound');
const root = path.resolve(__dirname, '../../../src/client');
function fixture(lifecycle = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/knack/index.html'), 'utf8')), timers = [];
  let receive, fail;
  const context = { document, setTimeout: (work, delay) => timers.push({ work, delay }), clearTimeout() {}, setInterval() {},
    HogKnackView: { create: () => ({ render() {}, refresh() {}, time() {} }) }, HogKnackResults: { render() {} },
    HogKnackTransport: { onState(fn) { receive = fn; }, onError(fn) { fail=fn; }, connect() {} } };
  const sounds = attach(context, 'knack', {lifecycle});
  for (const file of ['motion', 'game']) vm.runInNewContext(fs.readFileSync(path.join(root, 'games/knack/app/knack-' + file + '.js'), 'utf8'), context);
  const state = { id: 'knack-loss', phase: 'active', round: 1, player: { id: 'a', hand: [], eliminated: false }, table: [], legal: { swap: true } };
  return { state, sounds, timers, error: value => fail(value), render: value => receive(value), step() { timers.shift().work(); } };
}
test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{const f=fixture(true);f.render(f.state);f.render({...f.state,phase:'finished',winnerId:'a'});assert.equal(f.sounds.wins.length,0);f.step();f.step();assert.equal(f.sounds.wins.length,1);});

test('Kartentausch klingt nach Abgabe und Ankunft; ausgeschaltete Töne werden verworfen',()=>{
  const f=fixture(true),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  f.render(f.state);assert.equal(count('card-shuffle'),1);
  const swapped={...f.state,turnId:'b',turn:'opponent',action:{serial:1,type:'swap'},table:[{id:'t'}],player:{...f.state.player,hand:[{id:'h'}]}};
  f.render(swapped);f.step();assert.equal(count('card-play'),0);f.step();assert.equal(count('card-play'),1);
  f.sounds.setEnabled(false);const before=f.sounds.all.length;f.render({...swapped,action:{serial:2,type:'all'},turnId:'a',turn:'you'});f.step();f.step();f.error({message:'Abgewiesen'});assert.equal(f.sounds.all.length,before);
});

test('persönliches Ausscheiden klingt erst nach Abgabe und Ankunft der letzten Karten', () => {
  const f = fixture(); f.render(f.state);
  const end = { ...f.state, phase: 'finished', personalExit: true, player: { ...f.state.player, eliminated: true } };
  f.render(end); assert.equal(f.sounds.length, 0); assert.equal(f.timers[0].delay, 240); f.step();
  assert.equal(f.sounds.length, 0); assert.equal(f.timers[0].delay, 520); f.step(); f.render(end); assert.equal(f.sounds.length, 1);
});
test('ein verlorenes Leben, eigener Sieg und freiwillige Aufgabe bleiben still', () => {
  for (const extra of [{ phase: 'round-result' }, { phase: 'finished', winnerId: 'a' }, { phase: 'finished', personalExit: true, player: { id: 'a', hand: [], eliminated: true, resigned: true } }]) {
    const f = fixture(); f.render(f.state); f.render({ ...f.state, winnerId: 'b', ...extra }); while (f.timers.length) f.step(); assert.equal(f.sounds.length, 0);
  }
});
