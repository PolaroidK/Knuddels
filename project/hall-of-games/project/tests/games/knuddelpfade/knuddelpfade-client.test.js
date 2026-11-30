const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage, createElement } = require('../../support/client-dom');
function fixture(withSound = false) {
  const root = path.resolve(__dirname, '../../../src/client'), document = parsePage(fs.readFileSync(path.join(root, 'games/knuddelpfade/index.html'), 'utf8'));
  document.createTextNode = text => Object.assign(createElement('span'), { textContent: text });
  let receive, done; const effects = [], sent = [];
  const context = { document, HogResignConfirmation: { attach() {} }, HogPathsRoutes: { route: () => ({ exit: 0 }) },
    HogPathsBoard: { render() {}, showPreview() {}, preview: () => createElement('span'), describe: () => ({ label: 'Weg', detail: 'Pfad' }), animateMove: () => new Promise(resolve => { done = resolve; }) },
    HogPathsTransport: { onState(fn) { receive = fn; }, onError() {}, connect() {}, place(...args) { sent.push(args); }, resign() {}, replay() {} },
    HogVictoryFireworks: { play(options) { effects.push(options); } } };
  context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelpfade', withSound) : [];
  for (const file of ['app/hog-board-result.js', 'app/hog-victory.js', 'app/game-notice.js', 'games/knuddelpfade/app/knuddelpfade-result.js', 'games/knuddelpfade/app/knuddelpfade-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  context.HogBoardResult.install(document);
  const state = { id: 'p', phase: 'active', playerId: 'a', turn: 'you', players: [{ id: 'a', nick: 'Anna', colour: 'pink', alive: true }], hand: [{ template: 't', connections: [0,1] }], board: [], trails: [] };
  return { sounds, document, state, effects, sent, render: receive, finishMove: async () => { done(); await Promise.resolve(); } };
}
test('Wegaktionen sind nach ihrer Bewegung vertont; ein stumm geschaltetes Ausscheiden bleibt still', async () => {
  const f=fixture({lifecycle:true}),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;f.render(f.state);assert.equal(count('game-start'),1);
  const next={...f.state,lastMove:{player:'a',trace:[{x:0,y:0,entry:1,exit:2}]}};f.render(next);assert.equal(count('piece-place'),0);await f.finishMove();assert.equal(count('piece-place'),1);
  f.sounds.setEnabled(false);f.render({...next,players:[{...f.state.players[0],alive:false},{id:'b',alive:true}],lastMove:{player:'a',trace:[{x:1,y:0,entry:1,exit:2}]}});await f.finishMove();f.sounds.setEnabled(true);
  assert.equal(count('piece-capture'),0);assert.equal(f.sounds.length,0);
});

test('Ausscheiden erklingt einmal nach dem Weg, auch bevor die übrige Partie endet', async () => {
  const f = fixture(true); f.render(f.state);
  const end = { ...f.state, players: [{ ...f.state.players[0], alive: false }, { id: 'b', alive: true }], lastMove: { player: 'a', trace: [{ x: 0, y: 0, entry: 1, exit: 2 }] } };
  f.render(end); assert.equal(f.sounds.length, 0); await f.finishMove(); f.render(end); assert.equal(f.sounds.length, 1);
  const draw = fixture(true); draw.render({ ...draw.state, phase: 'finished', winner: 'draw' }); assert.equal(draw.sounds.length, 0);
});

test('erhält die Kachelauswahl bei unveränderten Meldungen', () => {
  const f = fixture(); f.render(f.state); f.document.getElementById('hand').children[0].onclick();
  f.render({ ...f.state, notice: 'Verbunden' }); f.document.getElementById('commit').onclick();
  assert.equal(f.sent.length, 1);
});
test('zeigt Neustartwarnungen auch ohne Brettänderung und erhält die Kachelauswahl', () => {
  const f = fixture(), warning = 'Die Hall of Games startet gleich neu; die Partie wird nicht gespeichert.';
  f.render(f.state); f.document.getElementById('hand').children[0].onclick();
  f.render({ ...f.state, notice: warning });
  assert.equal(f.document.getElementById('turn').textContent, warning);
  assert.equal(f.document.getElementById('notice').textContent, '');
  f.document.getElementById('commit').onclick(); assert.equal(f.sent.length, 1);
});
test('bewahrt eine während der Bewegung eintreffende Neustartwarnung', async () => {
  const f = fixture(), moving = { ...f.state, lastMove: { player: 'a', trace: [{ x: 0, y: 0, entry: 1, exit: 2 }] } };
  f.render(f.state); f.render(moving);
  f.render({ ...moving, notice: 'Die Hall of Games startet gleich neu.' });
  await f.finishMove();
  assert.equal(f.document.getElementById('turn').textContent, 'Die Hall of Games startet gleich neu.');
});
test('zeigt den einmaligen HOG-Abschluss erst nach dem letzten Weg', async () => {
  const f = fixture(), end = { ...f.state, phase: 'finished', winner: 'you', notice: 'Anna gewinnt.', lastMove: { player: 'a', trace: [{ x: 0, y: 0, entry: 1, exit: 2 }] } };
  f.render(end); f.render(end); assert.equal(f.effects.length, 0); assert.equal(f.document.getElementById('finish-summary').hidden, true);
  await f.finishMove(); assert.equal(f.effects.length, 1);
  assert.equal(f.effects[0].container, f.document.querySelector('.hog-board-result'));
  assert.equal(f.document.getElementById('turn').hidden, true); assert.equal(f.document.getElementById('notice').hidden, true);
});

test('persönliches Ausscheiden zeigt nach der Bewegung den Abschluss, während die übrigen weiterspielen', async () => {
  const f = fixture(), end = { ...f.state, players: [{...f.state.players[0], alive:false}, {id:'b',alive:true}, {id:'c',alive:true}, {id:'d',alive:true}], lastMove:{player:'a',trace:[{x:0,y:0,entry:1,exit:2}]} };
  f.render(f.state); f.render(end); assert.equal(f.document.getElementById('finish-summary').hidden,true);
  await f.finishMove(); f.render(end);
  assert.equal(f.document.getElementById('finish-summary').hidden,false);
  assert.equal(f.document.getElementById('finish-title').textContent,'Du bist ausgeschieden');
  assert.equal(f.document.getElementById('replay').hidden,false);
  assert.equal(f.document.getElementById('resign').hidden,true);
  assert.equal(f.document.getElementById('turn').hidden,true);
  assert.equal(f.document.getElementById('commit').disabled,true);
  assert.equal(f.document.querySelectorAll('.hog-board-result').length,1);
  assert.equal(f.effects.length,0);
});
