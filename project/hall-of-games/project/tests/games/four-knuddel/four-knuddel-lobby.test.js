const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installViews, lobbySession } = require('../../support/backend-views');

function player(userId, nick) {
  const data = {};
  return { getUserId: () => userId, getNick: () => nick, getPersistence: () => ({ getObject: (key, fallback) => data[key] || fallback, setObject: (key, value) => { data[key] = value; }, setNumber() {} }) };
}
function load(file, context) {
  const root = path.resolve(__dirname, '..', '..', '..', 'src', 'backend');
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
}
function setup(random) {
  const users = { 1: player(1, 'Alex'), 2: player(2, 'Bea') };
  const math = Object.create(Math);
  math.random = random || Math.random;
  const context = { HOG: { version: '0.6', core: { getChannelColours: () => ({}), random: { next: random || Math.random } }, game: {}, ui: {} }, KnuddelsServer: { getUser: (id) => users[id] }, JSON, Date, Math: math, setInterval: () => ({ unref() {} }), setTimeout: () => ({ unref() {} }), clearTimeout() {}, clearInterval() {} };
  const views = installViews(context); Object.values(users).forEach(views.attach);
  ['core/HogAiLevels.js', 'core/HogBoardSearch.js', 'core/HogComputerTurns.js', 'core/HogAiView.js', 'core/HogLobbyGames.js', 'core/HogGameStats.js', 'core/HogSessionPublisher.js', 'core/HogContactExpiry.js', 'core/HogLobbyPanelContent.js', 'core/HogLobbyPresence.js', 'core/HogLobbyStatePublisher.js', 'core/HogLobbyOverlay.js', 'core/HogLobbyFactory.js', 'core/HogPlayerColours.js', 'games/four-knuddel/domain/FourKnuddelComputer.js', 'games/four-knuddel/domain/FourKnuddelMatch.js', 'games/four-knuddel/ui/HogFourKnuddelEvents.js', 'games/four-knuddel/ui/HogFourKnuddelLobby.js'].forEach((file) => load(file, context));
  return { context, users };
}

test('startet 4-Knuddel ausschließlich durch den Beitritt in die eigene Lobby', () => {
  const { context, users } = setup(), received = [], match = context.HOG.game.createFourKnuddelMatch();
  const events = context.HOG.ui.createFourKnuddelEvents(match, { openGame: (session) => session });
  const lobby = context.HOG.ui.createFourKnuddelLobby(context.HOG.core.createLobbyFactory({ userFor: (id) => users[id] }), events);
  const alex = { sendEvent: (type, data) => received.push({ user: 'Alex', type, data }) };
  const bea = { sendEvent: (type, data) => received.push({ user: 'Bea', type, data }) };
  lobby.onEventReceived(users[1], 'hog:lobby:four-knuddel:create', { timeout: false, options: { colour: 'yellow' } }, lobbySession(context, users[1], 'four-knuddel', alex));
  lobby.onEventReceived(users[2], 'hog:lobby:four-knuddel:join', { id: 'four-knuddel-1', options: { colour: 'blue' } }, lobbySession(context, users[2], 'four-knuddel', bea));
  assert.ok(match.getGame(1));
  assert.equal(match.getGame(1).turnDeadline, null);
  assert.equal(match.getGame(1).players[0].colour, 'yellow');
  assert.equal(match.getGame(1).players[1].colour, 'blue');
  assert.equal(received.filter((event) => event.type === 'hog:four:state').length, 2);
});

test('sendet 4-Knuddel-Updates trotz einer toten Sitzung an den Gegner', () => {
  const { context, users } = setup(), match = context.HOG.game.createFourKnuddelMatch(), received = [];
  const events = context.HOG.ui.createFourKnuddelEvents(match, { openGame: (session) => session });
  events.startFromLobby({ players: [{ id: '1', nick: 'Alex' }, { id: '2', nick: 'Bea' }], settings: { timeout: false } }, [{ sendEvent() { throw new Error('closed'); } }, { sendEvent: (type, data) => received.push({ type, data }) }]);
  assert.equal(received.at(-1).type, 'hog:four:state');
});

test('startet eine Computerpartie direkt aus der 1-gegen-1-Lobby', () => {
  const { context, users } = setup(() => 0.75), match = context.HOG.game.createFourKnuddelMatch(), received = [];
  const events = context.HOG.ui.createFourKnuddelEvents(match, { openGame: (session) => session });
  const lobby = context.HOG.ui.createFourKnuddelLobby(context.HOG.core.createLobbyFactory({ userFor: (id) => users[id] }), events);
  const alex = { sendEvent: (type, data) => received.push({ type, data }) };
  lobby.onEventReceived(users[1], 'hog:lobby:four-knuddel:create', { timeout: false, options: { opponent: 'Computer', colour: 'yellow' } }, lobbySession(context, users[1], 'four-knuddel', alex));
  assert.equal(match.getGame(1).players[1].computer, true);
  assert.equal(match.getGame(1).players[0].colour, 'yellow');
  assert.equal(match.getGame(1).players[1].colour, 'red');
  assert.equal(received.at(-1).type, 'hog:four:state');
});

test('erhält alle acht Farben im echten Computer- und Beitrittspfad', () => {
  for (const colour of ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise']) {
    const { context, users } = setup(() => 0.75), match = context.HOG.game.createFourKnuddelMatch(), received = [];
    const events = context.HOG.ui.createFourKnuddelEvents(match, { openGame: session => session });
    const lobby = context.HOG.ui.createFourKnuddelLobby(context.HOG.core.createLobbyFactory({ userFor: id => users[id] }), events);
    lobby.onEventReceived(users[1], 'hog:lobby:four-knuddel:create', { timeout: false, options: { opponent: 'Computer', colour } }, lobbySession(context, users[1], 'four-knuddel', { sendEvent: (type, data) => received.push({ type, data }) }));
    assert.equal(match.getGame(1).players.find(player => player.id === '1').colour, colour);
    assert.equal(received.find(event => event.type === 'hog:four:state').data.player.colour, colour);
    const other = setup(), pair = other.context.HOG.game.createFourKnuddelMatch();
    const pairEvents = other.context.HOG.ui.createFourKnuddelEvents(pair, { openGame: session => session });
    pairEvents.startFromLobby({ settings: { timeout: false }, players: [{ id: '1', nick: 'Anna', options: { colour } }, { id: '2', nick: 'Ben', options: { colour } }] }, [{ sendEvent() {} }, { sendEvent() {} }]);
    assert.equal(pair.getGame(1).players[0].colour, colour); assert.notEqual(pair.getGame(1).players[1].colour, colour);
  }
});

test('lost den Beginn für Computerpartien aus und übernimmt die Schwierigkeit', () => {
  const { context, users } = setup(() => 0.25), match = context.HOG.game.createFourKnuddelMatch(), received = [];
  const events = context.HOG.ui.createFourKnuddelEvents(match, { openGame: (session) => session });
  const lobby = context.HOG.ui.createFourKnuddelLobby(context.HOG.core.createLobbyFactory({ userFor: (id) => users[id] }), events);
  lobby.onEventReceived(users[1], 'hog:lobby:four-knuddel:create', { timeout: false, options: { opponent: 'Computer', colour: 'yellow', level: 'hard', beginner: 'Ich' } }, lobbySession(context, users[1], 'four-knuddel', { sendEvent: (type, data) => received.push({ type, data }) }));
  assert.equal(match.getGame(1).computerLevel, 'hard');
  assert.equal(match.getGame(1).players[0].computer, true);
  assert.equal(match.getGame(1).players[0].nick, 'Mika (KI, schwer)');
  assert.match(received.at(-1).data.notice, /Mika beginnt/);
});

test('bietet die vollständige deutsche Farbwahl für den eigenen Knuddel an', () => {
  const { context } = setup();
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'src', 'backend', 'games', 'four-knuddel', 'ui', 'HogFourKnuddelLobby.js'), 'utf8');
  assert.ok(context.HOG.ui.createFourKnuddelLobby);
  assert.deepEqual(Array.from(context.HOG.core.playerColours.option('standard', 'red').values), ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise']);
  assert.match(source, /playerColours\.option\('standard', 'red'\)/);
  assert.match(source, /withAiLevelOption\(.*label: 'Schwierigkeit'/);
  assert.deepEqual(JSON.parse(JSON.stringify(context.HOG.core.aiLevels.option({ label: 'Schwierigkeit' }))), { id: 'level', label: 'Schwierigkeit', values: ['easy', 'medium', 'hard'], labels: { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer' }, default: 'medium' });
  assert.doesNotMatch(source, /label: 'Beginner'/);
});

test('reserviert bei jeder Knuddelfarbe eine andere Figur für den Gegner', () => {
  const { context } = setup();
  const match = context.HOG.game.createFourKnuddelMatch();
  ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'turquoise'].forEach((colour) => {
    const result = match.start([{ id: colour + '-1', nick: 'Alex', colour }, { id: colour + '-2', nick: 'Bea', colour }]);
    assert.equal(result.game.players[0].colour, colour);
    assert.notEqual(result.game.players[1].colour, colour);
  });
});
