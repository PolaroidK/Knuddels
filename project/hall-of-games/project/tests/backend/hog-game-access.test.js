const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const core = path.resolve(__dirname, '../../src/backend/core');
function load(name, context) { vm.runInNewContext(fs.readFileSync(path.join(core, name), 'utf8'), context, { filename: name }); }
function setup() {
  const values = {}, messages = [], deliveries = [], context = { HOG: { core: {}, game: {} }, KnuddelsServer: { getPersistence: () => ({ getString: (key, fallback) => key in values ? values[key] : fallback, setString: (key, value) => { values[key] = value; } }), getDefaultBotUser: () => ({ sendPrivateMessage: (text, users) => { messages.push(text); deliveries.push(users); } }) } };
  load('HogGameRegistry.js', context); load('HogGameAccess.js', context); load('HogGameCatalog.js', context);
  const registry = context.HOG.core.createGameRegistry(), access = context.HOG.core.createGameAccess(registry), catalog = context.HOG.game.createGameCatalog(registry, access), calls = [], changes = [];
  access.setChangedListener((entry, locked) => changes.push({ id: entry.id, locked }));
  registry.register({ id: 'knuno', catalog: { id: 'knuno', title: 'Knuno' }, open: () => calls.push('knuno') }); registry.register({ id: 'knuffeln', catalog: { id: 'knuffeln', title: 'Knuffeln' }, open: () => calls.push('knuffeln') });
  return { access, catalog, calls, changes, messages, deliveries, moderator: { isChannelModerator: () => true }, guest: { isChannelModerator: () => false } };
}

test('sperrt und gibt registrierte Spiele ausschließlich für MCMs frei', () => {
  const value = setup();
  assert.equal(value.access.command(value.guest, 'lock Knuno'), null); assert.match(value.messages.at(-1), /nur für Channelmoderatoren/);
  let changed = value.access.command(value.moderator, 'lock Knuno'); assert.equal(changed.gameId, 'knuno'); assert.equal(changed.locked, true); assert.deepEqual(value.changes, [{ id: 'knuno', locked: true }]); assert.equal(value.access.isLocked('knuno'), true); assert.equal(value.catalog.list().map((game) => game.id).join(','), 'knuffeln');
  assert.equal(value.catalog.open({}, 'knuno'), null); assert.match(value.messages.at(-1), /derzeit leider gesperrt/); assert.deepEqual(value.calls, []);
  changed = value.access.command(value.moderator, 'free Knuno'); assert.equal(changed.gameId, 'knuno'); assert.equal(changed.locked, false); assert.deepEqual(value.changes.at(-1), { id: 'knuno', locked: false }); value.catalog.open({}, 'knuno'); assert.deepEqual(value.calls, ['knuno']);
});

test('verarbeitet Spieltitel dynamisch und gibt verständliche Fehler aus', () => {
  const value = setup();
  const changed = value.access.command(value.moderator, 'lock knuffeln'); assert.equal(changed.gameId, 'knuffeln'); assert.equal(changed.locked, true);
  assert.deepEqual(JSON.parse(JSON.stringify(value.access.overview())), [{ id: 'knuno', title: 'Knuno', number: 1, locked: false }, { id: 'knuffeln', title: 'Knuffeln', number: 2, locked: true }]);
  assert.equal(value.access.set(value.moderator, 1, true).locked, true); assert.equal(value.access.isLocked('knuno'), true);
  assert.equal(value.access.command(value.moderator, 'free knuffeln').gameId, 'knuffeln');
  assert.equal(value.access.command(value.moderator, 'lock 2').gameId, 'knuffeln');
  assert.equal(value.access.command(value.moderator, 'lock unbekannt'), null); assert.match(value.messages.at(-1), /nicht gefunden/);
  assert.equal(value.access.command(value.moderator, 'lock'), null); assert.match(value.messages.at(-1), /Spielname oder ID/);
});

test('meldet MCMs gesperrte Spiele und die dynamische Befehlsübersicht privat', () => {
  const value = setup();
  value.moderator.isAppManager = () => true;
  value.access.command(value.moderator, 'lock Knuno'); assert.equal(value.access.command(value.moderator, 'locked').join(','), 'Knuno'); assert.match(value.messages.at(-1), /Derzeit gesperrt: Knuno \[ID: 1\]/);
  assert.equal(value.access.command(value.moderator, '').join(','), 'Knuno,Knuffeln'); assert.match(value.messages.at(-1), /HOG-Verwaltung/);
  assert.equal(value.access.help(value.moderator).join(','), 'Knuno,Knuffeln'); assert.match(value.messages.at(-1), /^HOG-Verwaltung:°#°°#°-> \/hog _\[öffnet die gruppierte Verwaltung\]_°#°-> \/update _\[AppManager/); assert.doesNotMatch(value.messages.at(-1), /hogupdate|hogtest|hogsaison|hogmeldungen/); assert.match(value.messages.at(-1), /-> _Knuno_ · _\[ID: 1\]_ · Status: _GESPERRT_ · °>freigeben\|\/hog free 1<° · sperren \(bereits gesperrt\)/); assert.doesNotMatch(value.messages.at(-1), /°>sperren\|\/hog lock 1</); assert.match(value.messages.at(-1), /-> _Knuffeln_ · _\[ID: 2\]_ · Status: _FREI_ · °>sperren\|\/hog lock 2<° · freigeben \(bereits frei\)/); assert.equal(value.deliveries.at(-1)[0], value.moderator);
  assert.equal(value.access.help(value.guest), null); assert.match(value.messages.at(-1), /nur für Channelmoderatoren/);
});

test('unterdrückt gesperrte Lobbys und Beitrittslinks zentral', () => {
  const context = { HOG: { core: { createLobbyGames: () => ({ list: () => [{ id: 'knuno-1' }], cancelAll: () => [], release() {}, onUserLeft() {} }), createGameStats: () => ({ leaderboard: () => [], forUser: () => ({}) }) } } };
  load('HogLobbyPanelContent.js', context); load('HogLobbyPresence.js', context); load('HogLobbyStatePublisher.js', context); load('HogLobbyOverlay.js', context); load('HogLobbyFactory.js', context);
  const lobby = context.HOG.core.createLobbyFactory({ gameAccess: { isLocked: () => true } }).create({ gameId: 'knuno', title: 'Knuno', minPlayers: 2, maxPlayers: 2 });
  const user = { canShowAppViewMode: () => true, getUserId: () => 1, getNick: () => 'Alex' };
  assert.equal(lobby.open(user), null); assert.equal(lobby.getOpenGames(user).length, 0); assert.equal(lobby.joinFromLink(user, 'knuno-1').error, 'Dieses Spiel ist derzeit leider gesperrt.');
});
