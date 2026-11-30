const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installViews, lobbySession } = require('../../support/backend-views');

function user(userId, nick) {
  const data = {};
  return { getUserId: () => userId, getNick: () => nick, getPersistence: () => ({ getObject: (key, fallback) => data[key] || fallback, setObject: (key, value) => { data[key] = value; }, setNumber() {} }) };
}
function load(file, context) { vm.runInNewContext(fs.readFileSync(path.join(path.resolve(__dirname, '..', '..', '..', 'src', 'backend'), file), 'utf8'), context, { filename: file }); }
function setup() {
  const users = { 1: user(1, 'Alex'), 2: user(2, 'Bea') };
  const context = { HOG: { version: '0.6', core: { getChannelColours: () => ({}), random: { index: () => 0 } }, game: {}, ui: {} }, KnuddelsServer: { getUser: (id) => users[id] }, JSON, Date, setInterval: () => ({ unref() {} }), setTimeout: () => ({ unref() {} }), clearTimeout() {}, clearInterval() {} };
  const views = installViews(context); Object.values(users).forEach(views.attach);
  ['core/HogAiLevels.js', 'core/HogSessionPublisher.js', 'core/HogContactExpiry.js', 'core/HogLobbyGames.js', 'core/HogGameStats.js', 'core/HogLobbyPanelContent.js', 'core/HogLobbyPresence.js', 'core/HogLobbyStatePublisher.js', 'core/HogLobbyOverlay.js', 'core/HogLobbyFactory.js', 'shared/pool/physics/pool-geometry.js', 'shared/pool/physics/pool-physics-core.js', 'shared/pool/domain/PoolBoardState.js', 'shared/pool/domain/PoolShotRules.js', 'shared/pool/domain/PoolComputer.js', 'shared/pool/domain/PoolComputerQueue.js', 'games/billiard/domain/EightBallPocketRule.js', 'games/billiard/domain/EightBallSnapshot.js', 'games/billiard/domain/EightBallGroupNotice.js', 'games/billiard/domain/EightBallComputerPlanning.js', 'games/billiard/domain/EightBallGameState.js', 'games/billiard/domain/EightBallShotResolver.js', 'games/billiard/domain/EightBallMatch.js', 'shared/pool/ui/HogPoolTurnFlow.js', 'shared/pool/ui/HogPoolEvents.js', 'shared/pool/ui/HogPoolLobby.js'].forEach((file) => load(file, context));
  return { context, users };
}

test('startet Online- und Computerpartien über die Billard-Lobby getrennt', () => {
  const { context, users } = setup(), received = [], match = context.HOG.game.createEightBallMatch();
  const events = context.HOG.ui.createEightBallEvents(match, { openTable: (session) => session });
  const lobby = context.HOG.ui.createPoolLobby(context.HOG.core.createLobbyFactory({ userFor: (id) => users[id] }), events);
  const source = fs.readFileSync(path.join(path.resolve(__dirname, '..', '..', '..', 'src', 'backend'), 'shared', 'pool', 'ui', 'HogPoolLobby.js'), 'utf8');
  assert.match(source, /variants: config\.variants \|\| \[\{ id: 'eight-ball', label: '8-Ball' \}\]/); assert.match(source, /id: 'eightOpposite'.*default: false/);
  const alex = { sendEvent: (type, data) => received.push({ user: 'Alex', type, data }) }, bea = { sendEvent: (type, data) => received.push({ user: 'Bea', type, data }) };
  lobby.onEventReceived(users[1], 'hog:lobby:billiard:create', { timeout: false, variant: 'eight-ball', options: { opponent: 'Spieler', level: 'Mittel' } }, lobbySession(context, users[1], 'billiard', alex));
  lobby.onEventReceived(users[2], 'hog:lobby:billiard:join', { id: 'billiard-1' }, lobbySession(context, users[2], 'billiard', bea));
  assert.equal(events.hasGame(users[1]), true);
  assert.equal(match.getGame(1).timeoutEnabled, false);
  events.onUserLeft(users[1]);
  lobby.onEventReceived(users[1], 'hog:lobby:billiard:create', { variant: 'eight-ball', options: { opponent: 'Computer', level: 'Schwer' } }, alex);
  assert.equal(events.hasGame(users[1]), true);
  assert.equal(match.getGame(1).level, 'hard');
  assert.equal(received.some((event) => event.type === 'hog:8ball:bot-shot'), false);
});
