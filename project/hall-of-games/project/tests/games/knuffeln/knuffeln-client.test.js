const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage, isVisible } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client');
function load(withSound = false) {
  const document = parsePage(fs.readFileSync(path.join(root, 'games/knuffeln/index.html'), 'utf8')), sent = [];
  let stateHandler, errorHandler, rollingFaces, settled;
  const context = { document, Image: function () { this.complete = true; }, addEventListener() {},
    HogKnuffelnTransport: { connect() {}, onState(fn) { stateHandler = fn; }, onError(fn) { errorHandler = fn; }, roll(held) { sent.push(['roll', Array.from(held)]); }, score(id) { sent.push(['score', id]); }, resign() { sent.push(['resign']); }, replay() { sent.push(['replay']); } },
    HogResignConfirmation: { attach() { return { reset() {} }; } },
    HogDiceRoll: { show() {}, play(values, render, done, options) { rollingFaces = values; render([6, 6, 6, 6, 6]); done(); settled = options.onSettled; } }
  }; context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuffeln', withSound) : [];
  for (const file of ['app/hog-board-result.js', 'app/game-notice.js', 'games/knuffeln/app/knuffeln-scorecards.js', 'games/knuffeln/app/knuffeln-game.js']) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  context.HogBoardResult.install(document);
  return { sounds, document, sent, nodes: new Proxy({}, { get: (_, id) => document.getElementById(id) }), render: value => stateHandler(value), error: value => errorHandler(value), rollingFaces: () => rollingFaces, settle() { const callback = settled; settled = null; callback(); } };
}
function game(rolls, dice, held) {
  const players = [{ id: '1', nick: 'Alex' }, { id: '2', nick: 'Bea' }].map(p => ({ ...p, card: { ones: null, chance: null }, result: { upper: 0, bonus: 0, total: 0 } }));
  return { phase: 'active', turn: 'you', turnId: '1', turnNick: 'Alex', rolls, dice, held, notice: '', player: players[0], players, ranking: [],
    categories: [{ id: 'ones', label: 'Einser', group: 'Oben' }, { id: 'chance', label: 'Chance', group: 'Unten' }], candidates: { ones: 3, chance: 18 } };
}
test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{for(const [scores,expected] of [[[20,10],1],[[20,20],0]]){const f=load({lifecycle:true}),start={...game(0,[],[]),id:'knuffeln-win'};f.render(start);f.render({...start,phase:'finished',ranking:[{id:'1',total:scores[0]},{id:'2',total:scores[1]}]});assert.equal(f.sounds.wins.length,expected);}});

test('Start und Zugwechsel verwenden die gemeinsame Tonsteuerung und bleiben ausschaltbar', () => {
  const f=load({lifecycle:true}),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  const start={...game(0,[],[]),id:'knuffeln-cues',turn:'opponent'};f.render(start);assert.equal(count('game-start'),1);
  f.render({...start,turn:'you'});assert.equal(count('turn-notification'),1);f.error({message:'Ungültig'});assert.equal(count('action-error'),1);
  f.sounds.setEnabled(false);f.render({...start,id:'stumm'});f.error({message:'Ungültig'});assert.equal(count('game-start'),1);assert.equal(count('action-error'),1);
});

test('persönliche Ranglistenniederlage klingt nach der Landung, geteilte Spitze bleibt still', () => {
  const f = load(true), start = { ...game(0, [], []), id: 'knuffeln-loss' }; f.render(start);
  f.render({ ...game(1, [1,2,3,4,5], []), id: start.id });
  const end = { ...start, phase: 'finished', ranking: [{ id: '2', nick: 'Bea', total: 20 }, { id: '1', nick: 'Alex', total: 10 }] };
  f.render(end); assert.equal(f.sounds.length, 0); f.settle(); f.render(end); assert.equal(f.sounds.length, 1);
  const tie = load(true); tie.render({ ...end, ranking: end.ranking.map(entry => ({ ...entry, total: 20 })) }); assert.equal(tie.sounds.length, 0);
});

test('animiert beim erneuten Wurf nur nicht abgelegte Knuffeln-Würfel', () => {
  const client = load(); client.render(game(1, [2, 3, 4, 5, 6], []));
  client.nodes.dice.children[0].dispatch('click');
  client.render(game(2, [2, 1, 1, 1, 1], [0]));
  assert.deepEqual(client.rollingFaces(), [2, 1, 1, 1, 1]);
  assert.equal(client.nodes['held-dice'].children.length, 1);
  assert.equal(client.nodes['held-dice'].children[0].className, 'die held');
  assert.equal(client.nodes['held-dice'].children[0].getAttribute('aria-label'), '2 Augen, behalten');
  assert.equal(client.nodes.dice.children.length, 4);
  assert.ok(client.nodes.dice.children.every(die => die.className === 'die rolling'));
});
test('ordnet abgelegte Knuffeln-Würfel aufsteigend nach Augenzahl', () => {
  const client = load(); client.render(game(1, [6, 2, 5, 3, 4], [0, 1, 2, 3, 4]));
  assert.deepEqual(client.nodes['held-dice'].children.map(die => die.getAttribute('aria-label')), ['2 Augen, behalten', '3 Augen, behalten', '4 Augen, behalten', '5 Augen, behalten', '6 Augen, behalten']);
});
test('sperrt Wurf und Wertung sofort bis zur Antwort und bis zur vollständigen 3D-Landung', () => {
  const f = load(); f.render(game(0, [], [])); f.nodes.roll.dispatch('click'); f.nodes.roll.dispatch('click');
  assert.deepEqual(f.sent, [['roll', []]]);
  f.render(game(1, [1, 2, 3, 4, 5], []));
  const scores = f.document.querySelectorAll('button.score-row');
  assert.ok(scores.every(button => button.disabled)); scores[0].dispatch('click'); f.nodes.roll.dispatch('click');
  assert.equal(f.sent.length, 1);
  f.settle(); assert.equal(f.nodes.roll.disabled, false);
  f.document.querySelector('button.score-row.can-score').dispatch('click');
  f.document.querySelector('button.score-row.can-score').dispatch('click');
  assert.deepEqual(f.sent.at(-1), ['score', 'ones']); assert.equal(f.sent.length, 2);
});
test('wartet mit dem einmaligen Brettabschluss auf die laufende Wurfsequenz', () => {
  const f = load(); const state = game(0, [], []); f.render(state);
  f.render(game(1, [1, 2, 3, 4, 5], []));
  f.render({ ...state, phase: 'finished', ranking: [{ nick: 'Alex', total: 40 }] });
  assert.equal(f.nodes.finish.hidden, true);
  f.settle();
  assert.equal(f.nodes.finish.hidden, false);
  assert.equal(f.nodes.status.textContent, '');
  assert.equal(isVisible(f.nodes.resign), false);
  assert.equal(f.document.querySelectorAll('.hog-board-result').length, 1);
  assert.equal(f.nodes.finish.parentNode.className, 'hog-board-result-panel');
  assert.equal(f.nodes.replay.parentNode.className, 'hog-board-result-actions');
});
test('animiert den ersten Gegnerwurf auch nach dem dritten eigenen Wurf', () => {
  const f = load(); f.render(game(3, [1, 2, 3, 4, 5], []));
  f.render({ ...game(1, [2, 2, 3, 3, 6], []), turn: 'opponent', turnId: '2', turnNick: 'Bea' });
  assert.deepEqual(f.rollingFaces(), [2, 2, 3, 3, 6]);
  assert.equal(f.nodes.status.textContent, 'Bea würfelt'); f.settle(); assert.equal(f.nodes.roll.disabled, true);
});
test('Blattwechsel verschiebt weder Spielaktionen noch gemeinsame Ergebnisszene', () => {
  const f = load(); f.render(game(1, [1, 2, 3, 4, 5], []));
  f.document.querySelectorAll('.mobile-player-tab')[1].dispatch('click');
  assert.equal(f.document.querySelector('.scorecard.selected').getAttribute('data-player-id'), '2');
  assert.equal(f.nodes.roll.parentNode.className, 'actions');
  assert.equal(f.nodes.status.parentNode.tagName, 'header');
  assert.equal(f.nodes.finish.parentNode.className, 'hog-board-result-panel');
  f.nodes.scorecards.dispatch('touchstart', { changedTouches: [{ clientX: 250, clientY: 200 }] });
  f.nodes.scorecards.dispatch('touchend', { changedTouches: [{ clientX: 340, clientY: 210 }] });
  assert.equal(f.document.querySelector('.scorecard.selected').getAttribute('data-player-id'), '1');
});
