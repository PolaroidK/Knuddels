const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const backend = path.resolve(__dirname, '..', '..', 'src', 'backend');
function create(profileUser, storage, achievements, testMode) {
  const messages = [], access = profileUser ? { mayAccess: () => true, getUserById: () => profileUser } : null, context = { HOG: { core: {} }, KnuddelsServer: { getDefaultBotUser: () => ({ sendPublicMessage: (message) => messages.push(message) }), getUserAccess: () => access, getPersistence: () => storage } };
  vm.runInNewContext(fs.readFileSync(path.join(backend, 'core', 'HogGameResultAnnouncement.js'), 'utf8'), context);
  return { messages, announce: context.HOG.core.createGameResultAnnouncement(null, null, achievements, testMode) };
}

test('meldet menschliche Spielsieger mit vorhandener Punktzahl genau einmal öffentlich', () => {
  const result = create(), game = { id: 'knack-4', phase: 'finished', winner: 'u1', players: [{ id: 'u1', nick: 'Alex' }, { id: 'bot', nick: 'Computer', computer: true }], result: { values: { u1: 31 } } };
  assert.equal(result.announce.announce({ title: 'Knack' }, game), true);
  assert.match(result.messages[0], /_Knack_:/); assert.match(result.messages[0], /Alex/); assert.match(result.messages[0], /_31 Punkten_/);
  assert.equal(result.announce.announce({ title: 'Knack' }, game), false);
  assert.equal(result.messages.length, 1);
});

test('überspringt Computer-, Solo- und unentschiedene Partien', () => {
  const result = create(), player = { id: 'u1', nick: 'Alex' };
  [['computer', { id: 'bot', nick: 'Computer', computer: true }], ['solo', player], ['draw', player]].forEach(([kind, winner]) => {
    result.announce.announce({ title: 'Test' }, { id: kind, phase: 'finished', winner: kind === 'draw' ? null : winner.id, solo: kind === 'solo', players: [winner] });
  });
  assert.equal(result.messages.length, 0);
});

test('meldet jede abgeschlossene Partie genau einmal an die Profil-Erfolge', () => {
  const recorded = [], result = create(null, null, { record: (...args) => recorded.push(args) }), duel = { id: 'duel-1', phase: 'finished', winner: 'u1', players: [{ id: 'u1', nick: 'Alex' }, { id: 'u2', nick: 'Sam' }] }, ai = { id: 'ai-1', phase: 'finished', winner: 'u1', players: [{ id: 'u1', nick: 'Alex' }, { id: 'computer', nick: 'Computer', computer: true }] }, solo = { id: 'solo-1', phase: 'finished', solo: true, players: [{ id: 'u1', nick: 'Alex' }] };
  result.announce.announce({ id: 'knack', title: 'Knack' }, duel); result.announce.announce({ id: 'schach', title: 'Schach' }, ai); result.announce.announce({ id: 'knuddelmory', title: 'Knuddelpärchen' }, solo); result.announce.announce({ id: 'knack', title: 'Knack' }, duel);
  assert.deepEqual(recorded.map((entry) => [entry[0], entry[2]]), [['knack', 'u1'], ['schach', 'u1'], ['knuddelmory', null]]);
});

test('überspringt nur als Test markierte Solo- oder Computerpartien bei den Profil-Erfolgen', () => {
  const recorded = [], result = create(null, null, { record: (...args) => recorded.push(args) }, { excludes: (game) => !!game.testGame });
  result.announce.announce({ id: 'knack', title: 'Knack' }, { id: 'test-1', phase: 'finished', winner: 'u1', testGame: true, players: [{ id: 'u1', nick: 'Alex' }, { id: 'computer', nick: 'Computer', computer: true }] });
  result.announce.announce({ id: 'knack', title: 'Knack' }, { id: 'duel-1', phase: 'finished', winner: 'u1', players: [{ id: 'u1', nick: 'Alex' }, { id: 'u2', nick: 'Sam' }] });
  assert.deepEqual(recorded.map((entry) => [entry[0], entry[2]]), [['knack', 'u1']]);
});

test('leitet Knuffeln-Sieger nur bei eindeutiger Ranglistenspitze ab', () => {
  const result = create(), game = { id: 'knuffeln-4', phase: 'finished', players: [{ id: 'u1', nick: 'Alex' }, { id: 'u2', nick: 'Sam' }], ranking: [{ id: 'u1', total: 211 }, { id: 'u2', total: 205 }] };
  assert.equal(result.announce.announce({ title: 'Knuffeln' }, game), true);
  assert.match(result.messages[0], /_Knuffeln_:/); assert.match(result.messages[0], /_211 Punkten_/);
  game.id = 'knuffeln-draw'; game.resultAnnounced = false; game.ranking[1].total = 211;
  assert.equal(result.announce.announce({ title: 'Knuffeln' }, game), false);
});

test('verwendet den Knuddels-Profil-Link des Siegers', () => {
  const result = create({ getNick: () => 'Alex', getProfileLink: (text) => '°>Profil von ' + text + '|/w Alex<°' });
  result.announce.announce({ title: 'Billard' }, { id: '8-3', phase: 'finished', winner: 'u1', players: [{ id: 'u1', nick: 'Alex' }] });
  assert.match(result.messages[0], /°>Profil von Alex\|\/w Alex<°/);
});

test('verwaltet zusätzliche gültige Vorlagen dauerhaft und erzeugt eine Vorschau', () => {
  const storage = { value: '', getString: () => storage.value, setString: (key, value) => { storage.value = value; } };
  const result = create(null, storage).announce, templates = [
    '🏆 {{game}}: {{winner}} gewinnt{{score}}!',
    '🎉 {{winner}} siegt bei {{game}}{{score}}!',
    '🌟 {{game}} geht an {{winner}}{{score}}!',
    '✨ {{winner}} gewinnt {{game}}{{score}}!'
  ];
  assert.equal(result.templates().length, 3);
  assert.equal(JSON.stringify(result.saveTemplates(templates).templates), JSON.stringify(templates));
  assert.deepEqual(JSON.parse(storage.value), templates);
  assert.equal(result.preview().length, 4);
  assert.match(result.preview()[0].text, /Knack/);
  assert.equal(result.saveTemplates(templates.slice(0, 1)).error, undefined);
  assert.ok(result.saveTemplates([]).error);
  assert.ok(result.saveTemplates(templates.concat(templates, templates, templates)).error);
});

test('bindet die gemeinsame Gewinnmeldung in jedes Spielpaket ein', () => {
  const games = [
    ['billiard', 'HogBilliardGame.js', 'HogPoolEvents.js'], ['four-knuddel', 'HogFourKnuddelGame.js', 'HogFourKnuddelEvents.js'], ['knack', 'HogKnackGame.js', 'HogKnackEvents.js'],
    ['knuddelcode', 'HogKnuddelcodeGame.js', 'HogKnuddelcodeEvents.js'], ['knuddelkaestchen', 'HogKnuddelkaestchenGame.js', 'HogKnuddelkaestchenEvents.js'], ['knuddelmory', 'HogKnuddelmoryGame.js', 'HogKnuddelmoryEvents.js'],
    ['knuddelmuehle', 'HogKnuddelmuehleGame.js', 'HogKnuddelmuehleEvents.js'], ['knuffeln', 'HogKnuffelnGame.js', 'HogKnuffelnEvents.js'], ['knuno', 'HogKnunoGame.js', 'HogKnunoEvents.js']
  ];
  games.forEach(([game, file, events]) => {
    const source = fs.readFileSync(path.join(backend, 'games', game, file), 'utf8');
    assert.match(source, /onGameFinished: function \(game\) \{ if \(shared\.results\) \{ shared\.results\.announce/);
    assert.match(fs.readFileSync(game === 'billiard' ? path.join(backend, 'shared', 'pool', 'ui', events) : path.join(backend, 'games', game, 'ui', events), 'utf8'), /callbacks\.onGameFinished/);
  });
});

test('meldet nach Aufgabe ausschließlich die verbliebene Person, auch bei weniger oder null Punkten', () => {
  for (const points of [0, 50]) {
    const result = create(), game = { id: 'knuddelzehn-resign-' + points, phase: 'finished', winner: 'u2', players: [{ id: 'u1', nick: 'Alex', resigned: true }, { id: 'u2', nick: 'Sam' }], ranking: [{ id: 'u2', total: points }, { id: 'u1', total: 9000, resigned: true }] };
    assert.equal(result.announce.announce({ id: 'knuddelzehn', title: 'Knuddelzehn' }, game), true);
    assert.match(result.messages[0], /Sam/); assert.doesNotMatch(result.messages[0], /Alex/);
    game.winner = 'u1'; game.resultAnnounced = false;
    assert.equal(result.announce.announce({ title: 'Knuddelzehn' }, game), false);
  }
});
