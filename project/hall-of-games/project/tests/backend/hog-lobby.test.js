const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installViews, lobbySession } = require('../support/backend-views');

const core = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core');
function load(file, context) { vm.runInNewContext(fs.readFileSync(path.join(core, file), 'utf8'), context, { filename: file }); }
function loadGameGuide(file, context) { const source = path.resolve(__dirname, '..', '..', 'src', 'backend', file); vm.runInNewContext(fs.readFileSync(source, 'utf8'), context, { filename: file }); }
function player(userId, nick) {
  const data = {}, numbers = {};
  return { getUserId: () => userId, getNick: () => nick, getProfileLink: (text) => '°>_' + text + '_|/w ' + nick + '<°', getPersistence: () => ({ getObject: (key, fallback) => data[key] || fallback, setObject: (key, value) => { data[key] = value; }, setNumber: (key, value) => { numbers[key] = value; }, number: (key) => numbers[key] || 0 }) };
}
function setup() {
  let time = 0; const users = { 1: player(1, 'Alex'), 2: player(2, 'Bea'), 3: player(3, 'Chris') }, publicMessages = [];
  const context = { HOG: { version: '0.6', core: { getChannelColours: () => ({ ground: '#112233', ink: '#ffffff' }), assetPath: (pathname) => pathname, htmlFile: (pathname, data) => new context.HTMLFile(pathname, data) } }, KnuddelsServer: { getUser: (id) => users[id], getFullImagePath: (asset) => 'https://hog.example/' + asset, getDefaultBotUser: () => ({ sendPublicMessage: (message) => publicMessages.push(message) }) }, UserPersistenceNumbers: { getSortedEntries: (key) => Object.keys(users).map((id) => ({ getUser: () => users[id], getValue: () => users[id].getPersistence().number(key) })).filter((entry) => entry.getValue()).sort((a, b) => b.getValue() - a.getValue()) }, setInterval: () => ({ unref() {} }), clearInterval: () => {}, Date, JSON };
  const views = installViews(context); Object.values(users).forEach(views.attach);
  load('HogLobbyGames.js', context); load('HogGameStats.js', context); load('HogSessionPublisher.js', context); load('HogLobbyAnnouncement.js', context); ['games/billiard/ui/HogBilliardGuide.js', 'games/four-knuddel/ui/HogFourKnuddelGuide.js', 'games/halma/ui/HalmaGuide.js', 'games/knack/ui/HogKnackGuide.js', 'games/knuddel-aergere-dich-nicht/ui/HogKnuddelAergereDichNichtGuide.js', 'games/knuddelcode/ui/HogKnuddelcodeGuide.js', 'games/knuddelkaestchen/ui/HogKnuddelkaestchenGuide.js', 'games/knuddelpfade/ui/HogKnuddelpfadeGuide.js', 'games/knuddelminen/ui/HogKnuddelminenGuide.js', 'games/knuddelmory/ui/HogKnuddelmoryGuide.js', 'games/knuddelmuehle/ui/HogKnuddelmuehleGuide.js', 'games/knuffeln/ui/HogKnuffelnGuide.js', 'games/knuno/ui/HogKnunoGuide.js', 'games/reversi/ui/HogReversiGuide.js', 'games/schach/ui/HogSchachGuide.js'].forEach((file) => loadGameGuide(file, context)); load('HogLobbyPresentation.js', context); load('HogLobbyPanelContent.js', context); load('HogLobbyPresence.js', context); load('HogLobbyStatePublisher.js', context); load('HogLobbyOverlay.js', context); load('HogLobbyFactory.js', context);
  return { context, users, publicMessages, now: () => time, advance: (milliseconds) => { time += milliseconds; } };
}
function config(gameId) { return { gameId, title: gameId, icon: '🎮', image: 'assets/game-art/test.jpg', subtitle: 'Test', roles: ['Rot', 'Gelb'], options: [{ id: 'ranked', label: 'Wertung', type: 'toggle', default: true }], minPlayers: 2, maxPlayers: 2 }; }

test('erstellt ein offenes Spiel und startet es beim Beitritt', () => {
  const { context, users, now } = setup(), games = context.HOG.core.createLobbyGames(config('spiel-a'), now);
  assert.equal(games.create(users[1], { timeout: true }).entry.ownerNick, 'Alex');
  assert.equal(games.list(users[2]).length, 1);
  assert.equal(games.join(users[2], 'spiel-a-1').started.players.length, 2);
  assert.equal(games.isActive(1), true); assert.equal(games.isActive(2), true);
  assert.match(games.create(users[1], {}).error, /laufenden Partie/);
});

test('startet konfigurierbare Mehrspielerlobbys bei der gewählten Spielerzahl', () => {
  const { context, users, now } = setup(), settings = config('knuffeln'); settings.maxPlayers = 4; settings.options.push({ id: 'playerCount', label: 'Spielerzahl', values: ['2', '3', '4'], default: '2' });
  const games = context.HOG.core.createLobbyGames(settings, now);
  games.create(users[1], { options: { playerCount: '3' } });
  assert.equal(games.list(users[2])[0].maxPlayers, 3); assert.equal(games.join(users[2], 'knuffeln-1').entry.players.length, 2);
  assert.equal(games.join(users[3], 'knuffeln-1').started.players.length, 3);
});

test('reserviert persönliche Farbauswahlen bereits in der offenen Lobby', () => {
  const { context, users, now } = setup(), settings = config('farben');
  settings.options.push({ id: 'colour', label: 'Dein Knuddel', values: ['red', 'yellow', 'blue'], default: 'red', perPlayer: true });
  const games = context.HOG.core.createLobbyGames(settings, now);
  games.create(users[1], { options: { colour: 'blue' } });
  assert.deepEqual(games.list(users[2])[0].playerOptions, [{ colour: 'blue' }]);
  assert.match(games.join(users[2], 'farben-1', { options: { colour: 'blue' } }).error, /bereits reserviert/);
  const result = games.join(users[2], 'farben-1', { options: { colour: 'yellow' } });
  assert.equal(result.started.players[0].options.colour, 'blue');
  assert.equal(result.started.players[1].options.colour, 'yellow');
});

test('kündigt öffentliche Lobbys mit einem direkten Beitrittslink an', () => {
  const { context, users, publicMessages, now } = setup(), lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id], announcements: context.HOG.core.createLobbyAnnouncement() }).create(config('spiel-a'));
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:create', {}, lobbySession(context, users[1], 'spiel-a', { sendEvent() {} }));
  assert.match(publicMessages[0], /Alex.*spiel-a.*\/join spiel-a spiel-a-1/);
  assert.match(publicMessages[0], /°>https:\/\/hog\.example\/assets\/nicklist\/spiel-a\.png<° spiel-a/);
  lobby.onEventReceived(users[2], 'hog:lobby:spiel-a:invite', { invitedNick: 'Chris' }, lobbySession(context, users[2], 'spiel-a', { sendEvent() {} }));
  assert.equal(publicMessages.length, 1);
});

test('pflegt die öffentliche Lobby-Ankündigung mit ihren dynamischen Bestandteilen', () => {
  const { context, users, publicMessages } = setup(), values = {}, storage = { getString: (key, fallback) => key in values ? values[key] : fallback, setString: (key, value) => { values[key] = value; } }, announcement = context.HOG.core.createLobbyAnnouncement(storage), entry = { id: 'spiel-a-1', settings: { private: false } };
  assert.match(announcement.save('🎲 {{player}} eröffnet _{{game}}_. {{join}}').message, /gespeichert/);
  assert.equal(announcement.announce(users[1], config('spiel-a'), entry), true);
  assert.match(publicMessages[0], /Alex.*spiel-a.*\/join spiel-a spiel-a-1/);
  assert.match(announcement.save('Zu kurz').error, /\{\{player\}\}/);
});

test('tritt einer Lobby über den Beitrittslink bei und startet die Partie', () => {
  const { context, users, now } = setup(), started = [], sent = [];
  context.HTMLFile = function (pathname, data) { this.pathname = pathname; this.data = data; };
  context.AppViewMode = { Popup: 'popup', Overlay: 'overlay' }; context.AppContent = { overlayContent: (file) => ({ file, setResponsive() {} }) };
  users[2].canShowAppViewMode = () => true; users[2].getAppContentSession = () => null; users[2].sendAppContent = (content) => { sent.push(content); return { getUser: () => users[2], sendEvent() {} }; };
  const settings = config('spiel-a'); settings.onStarted = (entry, sessions) => started.push({ entry, sessions });
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(settings);
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:create', {}, lobbySession(context, users[1], 'spiel-a', { getUser: () => users[1], sendEvent() {} }));
  assert.equal(lobby.joinFromLink(users[2], 'spiel-a-1').started.players.length, 2);
  assert.equal(sent[0].file.pathname, 'lobby.html'); assert.equal(started.length, 1); assert.equal(started[0].sessions[1].getUser(), users[2]);
});

test('übernimmt nur konfigurierte Spielvarianten in offene Partien', () => {
  const { context, users, now } = setup(), settings = config('spiel-a'); settings.variants = [{ id: 'klassisch', label: 'Klassisch' }];
  const games = context.HOG.core.createLobbyGames(settings, now);
  assert.equal(games.create(users[1], { variant: 'unbekannt' }).entry.settings.variant, 'klassisch');
  assert.equal(games.list(users[2])[0].variantLabel, 'Klassisch');
});

test('erhält die gezielte Farbauswahl beim Laden und schützt private Einladungen', () => {
  const { context, users, now } = setup(), sent = [], started = [], settings = config('farben');
  context.HTMLFile = function (pathname, data) { this.pathname = pathname; this.data = data; };
  users[2].sendAppContent = () => ({ sendEvent: (type, data) => sent.push({ type, data }) });
  settings.playerChoice = true; settings.options = [{ id: 'colour', perPlayer: true, values: ['red', 'blue'], default: 'red' }]; settings.onStarted = (entry) => started.push(entry);
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(settings);
  lobby.onEventReceived(users[1], 'hog:lobby:farben:invite', { invitedNick: 'Bea', options: { colour: 'red' } }, lobbySession(context, users[1], 'farben', { sendEvent() {} }));
  assert.match(lobby.joinFromLink(users[3], 'farben-1').error, /nicht.*freigegeben/);
  assert.equal(lobby.joinFromLink(users[2], 'farben-1').pending, true);
  assert.equal(sent.at(-1).data.joinId, 'farben-1');
  const session = users[2].getAppContentSession(context.AppViewMode.Overlay);
  lobby.onEventReceived(users[2], 'hog:lobby:farben:list', {}, session);
  assert.equal(sent.at(-1).data.joinId, 'farben-1', 'Der Zielbezug bleibt für den ersten Clientabruf erhalten.');
  assert.deepEqual(sent.at(-1).data.games[0].playerOptions, [{ colour: 'red' }]);
  assert.equal(sent.at(-1).data.games[0].variantLabel, '');
  const payload = sent.at(-1).data, serialized = JSON.stringify(payload);
  assert.deepEqual(JSON.parse(serialized), payload, 'Auch Spiele ohne Varianten liefern vollständig JSON-kompatible Zustände.');
  assert.ok(serialized.length < 9500, 'Der vollständige Lobbyzustand bleibt innerhalb des HOG-Payloadbudgets.');
  lobby.onEventReceived(users[2], 'hog:lobby:farben:join', { id: 'farben-1', options: { colour: 'blue' } }, session);
  assert.equal(started.length, 1); assert.deepEqual(started[0].players.map((entry) => entry.options.colour), ['red', 'blue']);
});

test('öffnet die eigene Partie aus der Übersicht zur Verwaltung und erlaubt Abbrechen', () => {
  const { context, users, now } = setup(), sent = [], settings = config('spiel-a');
  context.HTMLFile = function (pathname, data) { this.pathname = pathname; this.data = data; };
  users[1].sendAppContent = () => ({ sendEvent: (type, data) => sent.push({ type, data }) });
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(settings);
  const original = lobbySession(context, users[1], 'spiel-a', { sendEvent: (type, data) => sent.push({ type, data }) });
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:create', {}, original);
  assert.equal(lobby.joinFromLink(users[1], 'spiel-a-1').pending, true);
  const session = users[1].getAppContentSession(context.AppViewMode.Overlay);
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:list', {}, session);
  assert.equal(sent.at(-1).data.joinId, 'spiel-a-1'); assert.equal(sent.at(-1).data.games[0].own, true);
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:cancel', {}, session);
  assert.equal(lobby.getOpenGames(users[1]).length, 0);
});

test('auch der direkte Lobbybeitritt schützt ein fremdes Popup vor einem Partiestart', () => {
  const { context, users, now } = setup(), started = [], settings = config('spiel-a');
  settings.onStarted = (entry) => started.push(entry);
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(settings);
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:create', {}, lobbySession(context, users[1], 'spiel-a', { sendEvent() {} }));
  const views = context.HOG.core.viewSessions;
  const foreign = views.open(users[2], { owner: 'panel:anderes', mode: context.AppViewMode.Popup, create: () => context.AppContent.popupContent({ path: 'hilfe.html' }, 700, 600) });
  assert.ok(foreign);
  assert.match(lobby.joinFromLink(users[2], 'spiel-a-1').error, /schließe zuerst/);
  assert.equal(started.length, 0); assert.equal(users[2].getAppContentSession(context.AppViewMode.Popup), foreign);
  assert.equal(lobby.getOpenGames(users[2])[0].playerCount, 1);
});

test('verhindert doppeltes Erstellen und den Beitritt zum eigenen Spiel', () => {
  const { context, users, now } = setup(), games = context.HOG.core.createLobbyGames(config('spiel-a'), now);
  games.create(users[1], {});
  assert.match(games.create(users[1], {}).error, /bereits eine offene/);
  assert.match(games.join(users[1], 'spiel-a-1').error, /eigenen Spiel/);
});

test('bindet Teilnehmer eines noch offenen Mehrspieler-Spiels an diese Lobby', () => {
  const { context, users, now } = setup(), settings = config('spiel-a'); settings.maxPlayers = 3;
  const games = context.HOG.core.createLobbyGames(settings, now);
  games.create(users[1], {}); games.join(users[2], 'spiel-a-1');
  assert.match(games.create(users[2], {}).error, /bereits eine offene/);
  assert.match(games.join(users[2], 'spiel-a-1').error, /bereits einem offenen/);
});

test('lässt offene Spiele verfallen und beim Verlassen abbrechen', () => {
  const { context, users, now, advance } = setup(), games = context.HOG.core.createLobbyGames(config('spiel-a'), now);
  games.create(users[1], {}); advance(600000);
  assert.equal(games.expire(now()), true); assert.match(games.join(users[2], 'spiel-a-1').error, /nicht mehr verfügbar/);
  games.create(users[1], {}); assert.equal(games.onUserLeft(users[1]), true); assert.equal(games.list(users[2]).length, 0);
});

test('zeigt private Spiele nur dem eingeladenen Nick', () => {
  const { context, users, now } = setup(), games = context.HOG.core.createLobbyGames(config('spiel-a'), now);
  games.create(users[1], { private: true, invitedNick: 'Bea' });
  assert.equal(games.list(users[2]).length, 1); assert.equal(games.list(users[3]).length, 0);
  assert.match(games.join(users[3], 'spiel-a-1').error, /private Spiel/);
});

test('trennt offene Spiele vollständig zwischen Lobby-Instanzen', () => {
  const { context, users, now } = setup(), first = context.HOG.core.createLobbyGames(config('spiel-a'), now), second = context.HOG.core.createLobbyGames(config('spiel-b'), now);
  first.create(users[1], {}); second.create(users[2], {});
  assert.equal(first.list(users[3]).length, 1); assert.equal(first.list(users[3])[0].ownerNick, 'Alex');
  assert.equal(second.list(users[3]).length, 1); assert.equal(second.list(users[3])[0].ownerNick, 'Bea');
});

test('begrenzt die sichtbare Liste offener Spiele auf zwanzig Einträge', () => {
  const { context, now } = setup(), games = context.HOG.core.createLobbyGames(config('spiel-a'), now), viewer = player(99, 'Viewer');
  for (let index = 0; index < 22; index += 1) { games.create(player(index + 10, 'Spieler' + index), {}); }
  assert.equal(games.list(viewer).length, 20);
});

test('speichert Statistik und Rangliste getrennt je Spiel', () => {
  const { context, users } = setup(), stats = context.HOG.core.createGameStats((id) => users[id]);
  stats.recordResult('spiel-a', 1, 2, false); stats.recordResult('spiel-b', 2, 1, true);
  assert.deepEqual(stats.forUser(users[1], 'spiel-a'), { games: 1, wins: 1, draws: 0, humanGames: 1 });
  assert.deepEqual(stats.forUser(users[1], 'spiel-b'), { games: 1, wins: 0, draws: 1, humanGames: 1 });
  assert.equal(stats.leaderboard('spiel-a')[0].nick, 'Alex'); assert.equal(stats.leaderboard('spiel-b').length, 0);
});

test('speichert das Ergebnis des erreichbaren Spielers, wenn der andere nicht mehr geladen werden kann', () => {
  const { context, users } = setup(), stats = context.HOG.core.createGameStats();
  context.KnuddelsServer.getUserAccess = () => ({ mayAccess: (id) => id === 1, getUserById: (id) => id === 1 ? users[1] : null });
  context.KnuddelsServer.getUser = () => null;
  assert.doesNotThrow(() => stats.recordResult('spiel-a', 1, 2, false));
  assert.deepEqual(stats.forUser(users[1], 'spiel-a'), { games: 1, wins: 1, draws: 0, humanGames: 1 });
  assert.equal(stats.leaderboard('spiel-a')[0].nick, 'Alex');
});

test('sortiert die Bestenliste unabhängig von der Reihenfolge der Plattformwerte nach Siegen', () => {
  const { context, users } = setup(), stats = context.HOG.core.createGameStats((id) => users[id]);
  context.UserPersistenceNumbers.getSortedEntries = () => [
    { getUser: () => users[2], getValue: () => 0 },
    { getUser: () => users[1], getValue: () => 4 }
  ];
  assert.deepEqual(stats.leaderboard('spiel-a'), [{ nick: 'Alex', wins: 4 }, { nick: 'Bea', wins: 0 }]);
});

test('sendet nur begrenzte, prüfbare Lobby-Payloads an geöffnete Sitzungen', () => {
  const { context, users, now } = setup(), sent = [], lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(config('spiel-a'));
  const session = { sendEvent: (type, data) => sent.push({ type, data }) };
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:list', {}, lobbySession(context, users[1], 'spiel-a', session));
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:create', {}, lobbySession(context, users[1], 'spiel-a', session));
  assert.ok(sent.length >= 2); assert.ok(sent.every((event) => JSON.stringify(event.data).length <= 9000));
  assert.equal(sent.at(-1).data.games.length, 1);
});

test('cached Rangliste und sendet bei Lobby-Refresh nur die Spieleliste', () => {
  const { context, users, now, advance } = setup(), sent = [], calls = { ranking: 0 };
  const stats = { forUser: () => ({ games: 1, wins: 1, draws: 0 }), leaderboard: () => { calls.ranking += 1; return [{ nick: 'Alex', wins: 1 }]; }, recordResult() {} };
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id], stats }).create(config('spiel-a'));
  const session = { sendEvent: (type, data) => sent.push({ type, data }) };
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:list', {}, lobbySession(context, users[1], 'spiel-a', session));
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:create', {}, lobbySession(context, users[1], 'spiel-a', session));
  assert.equal(calls.ranking, 1);
  assert.equal('stats' in sent.at(-1).data, false);
  assert.equal('ranking' in sent.at(-1).data, false);
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:stats', {}, lobbySession(context, users[1], 'spiel-a', session));
  assert.equal(calls.ranking, 1);
  advance(60000); lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:ranking', {}, lobbySession(context, users[1], 'spiel-a', session));
  assert.equal(calls.ranking, 2);
  lobby.recordResult(1, 2, false); lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:list', {}, lobbySession(context, users[1], 'spiel-a', session));
  assert.equal(calls.ranking, 3);
});

test('wertet menschliche Duelle auch bei aktiviertem Testmodus', () => {
  const { context, users, now } = setup(), recorded = [], stats = { forUser: () => ({ games: 0, wins: 0, draws: 0 }), leaderboard: () => [], recordResult: (...args) => recorded.push(args) };
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id], stats, testMode: { isEnabled: () => true } }).create(config('spiel-a'));
  lobby.recordResult(1, 2, false);
  assert.deepEqual(recorded, [['spiel-a', 1, 2, false]]);
});

test('wertet nur Partien gegen Menschen für Ranglisten und Spielnachweise', () => {
  const { context, users, now } = setup(), stats = context.HOG.core.createGameStats((id) => users[id]);
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id], stats }).create(config('spiel-a'));
  lobby.recordResult(1, 'computer-1', false, { computer: true, players: [{ id: '1' }, { id: 'computer-1', computer: true }] });
  assert.equal(stats.forUser(users[1], 'spiel-a').games, 0); assert.equal(lobby.playedBy(users[1]), false);
  lobby.recordResult(1, 2, false, { players: [{ id: '1' }, { id: '2' }] });
  assert.equal(stats.forUser(users[1], 'spiel-a').humanGames, 1); assert.equal(lobby.playedBy(users[1]), true);
});

test('übernimmt Ergebnisstände vor dem Menschen-Filter in die sichtbare Spielhistorie', () => {
  const { context, users, now } = setup(), stats = context.HOG.core.createGameStats((id) => users[id]);
  users[1].getPersistence().setObject('hog:lobby:stats:spiel-a', { games: 4, wins: 4, draws: 0 });
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id], stats }).create(config('spiel-a'));
  assert.deepEqual(stats.forUser(users[1], 'spiel-a'), { games: 4, wins: 4, draws: 0, humanGames: 4 });
  assert.equal(lobby.playedBy(users[1]), true);
  stats.recordResult('spiel-a', 1, 2, false);
  assert.deepEqual(stats.forUser(users[1], 'spiel-a'), { games: 5, wins: 5, draws: 0, humanGames: 5 });
});

test('setzt den Lobby-Refresh nach einer toten Sitzung für übrige Nutzer fort', () => {
  const { context, users, now } = setup(), received = [], dead = { sendEvent() {} }, bea = { sendEvent: (type, data) => received.push({ type, data }) }, lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(config('spiel-a'));
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:list', {}, lobbySession(context, users[1], 'spiel-a', dead));
  lobby.onEventReceived(users[2], 'hog:lobby:spiel-a:list', {}, lobbySession(context, users[2], 'spiel-a', bea));
  dead.sendEvent = () => { throw new Error('closed'); };
  lobby.onEventReceived(users[2], 'hog:lobby:spiel-a:create', {}, lobbySession(context, users[2], 'spiel-a', bea));
  assert.equal(received.filter((event) => event.type === 'hog:lobby:spiel-a:state').length > 1, true);
});

test('lehnt neue Lobby-Partien im Sperrmodus ab', () => {
  const { context, users, now } = setup(), sent = [], lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id], isDraining: () => true }).create(config('spiel-a'));
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:create', {}, lobbySession(context, users[1], 'spiel-a', { sendEvent: (type, data) => sent.push({ type, data }) }));
  assert.match(sent.at(-1).data.message, /Neue Partien sind gerade gesperrt/);
  assert.equal(lobby.getOpenGames(users[1]).length, 0);
});

test('öffnet die konfigurierte Lobby als 620-mal-430-Overlay und übergibt den Start', () => {
  const { context, users, now } = setup(), sent = [], started = [];
  context.HTMLFile = function (pathname, data) { this.pathname = pathname; this.data = data; };
  context.AppViewMode = { Popup: 'popup', Overlay: 'overlay' };
  context.AppContent = { overlayContent: (file, width, height) => ({ file, width, height, setResponsive(value) { this.responsive = value; } }) };
  users[1].canShowAppViewMode = () => true; users[1].getAppContentSession = () => null; users[1].sendAppContent = (content) => { sent.push(content); return { sendEvent() {} }; };
  const settings = config('spiel-a'); settings.onStarted = (entry) => started.push(entry); const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(settings);
  lobby.open(users[1]); assert.deepEqual([sent[0].width, sent[0].height], [620, 430]); assert.equal(sent[0].file.pathname, 'lobby.html'); assert.equal(sent[0].file.data.lobby.image, 'assets/game-art/test.jpg');
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:create', { timeout: false, options: { ranked: false } }, lobbySession(context, users[1], 'spiel-a', { sendEvent() {} })); lobby.onEventReceived(users[2], 'hog:lobby:spiel-a:join', { id: 'spiel-a-1' }, lobbySession(context, users[2], 'spiel-a', { sendEvent() {} }));
  assert.equal(started[0].settings.timeout, false); assert.equal(started[0].settings.options.ranked, false);
});

test('öffnet Rangliste und Hilfe als eigenes Popup der gemeinsamen Spiellobby', () => {
  const { context, users, now } = setup(), sent = [], removed = [];
  context.HTMLFile = function (pathname, data) { this.pathname = pathname; this.data = data; };
  context.AppViewMode = { Overlay: 'overlay', Popup: 'popup' };
  context.AppContent = { popupContent: (file, width, height) => ({ file, width, height, setResponsive(value) { this.responsive = value; } }) };
  users[1].canShowAppViewMode = () => true; users[1].sendAppContent = (content) => { sent.push(content); content.addCloseListener((user, closed, replacing) => removed.push(replacing)); return {}; };
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(config('spiel-a'));
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:panel', { panel: 'ranking' }, lobbySession(context, users[1], 'spiel-a', { sendEvent() {} }));
  assert.equal(sent[0].file.pathname, 'lobby-panel.html'); assert.deepEqual([sent[0].width, sent[0].height], [480, 520]); assert.equal(sent[0].file.data.panel.title, 'Rangliste');
  lobby.onEventReceived(users[1], 'hog:lobby:spiel-a:panel', { panel: 'help' }, lobbySession(context, users[1], 'spiel-a', { sendEvent() {} }));
  assert.deepEqual(removed, [true]); assert.equal(sent[1].file.data.panel.title, 'spiel-a · Spielanleitung'); assert.equal(sent[1].file.data.panel.help.sections.length > 0, true);
});

test('übergibt die persönlichen Vorgaben einmalig beim Öffnen an die Lobby', () => {
  const { context, users, now } = setup(), sent = [], preferences = { timeout: false, private: true, level: 'hard' };
  context.HTMLFile = function (pathname, data) { this.pathname = pathname; this.data = data; };
  context.AppViewMode = { Popup: 'popup', Overlay: 'overlay' }; context.AppContent = { overlayContent: (file) => ({ file, setResponsive() {} }) };
  users[1].canShowAppViewMode = () => true; users[1].getAppContentSession = () => null; users[1].sendAppContent = (content) => { sent.push(content); return {}; };
  context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id], settings: { get: () => preferences } }).create(config('spiel-a')).open(users[1]);
  assert.deepEqual(sent[0].file.data.lobby.settings, preferences);
});

test('begrenzt die spielbezogene Lobby-Hilfe auf 600 Zeichen', () => {
  const { context, users, now } = setup(), sent = [], settings = config('spiel-a');
  context.HTMLFile = function (pathname, data) { this.pathname = pathname; this.data = data; };
  context.AppViewMode = { Popup: 'popup', Overlay: 'overlay' }; context.AppContent = { overlayContent: (file) => ({ file, setResponsive() {} }) };
  users[1].canShowAppViewMode = () => true; users[1].getAppContentSession = () => null; users[1].sendAppContent = (content) => { sent.push(content); return {}; };
  settings.help = 'x'.repeat(700); context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(settings).open(users[1]);
  assert.equal(sent[0].file.data.lobby.help.sections[0].text.length, 600);
});

test('liefert jeder Spiellobby eine vollständige Anleitung statt einer Satzliste', () => {
  const { context } = setup(), expected = ['billiard', 'four-knuddel', 'halma', 'knack', 'knuddel-aergere-dich-nicht', 'knuddelcode', 'knuddelkaestchen', 'knuddelpfade', 'knuddelmory', 'knuddelmuehle', 'knuffeln', 'knuno', 'reversi', 'schach'];
  expected.forEach((gameId) => {
    const guide = context.HOG.core.lobbyHelp(context.HOG.core.gameGuides[gameId]);
    assert.equal(guide.sections.length, ['billiard', 'knuddelcode'].includes(gameId) ? 5 : 4, gameId);
    assert.equal(guide.sections.every((section) => section.title && section.text.length > 80), true, gameId);
  });
});

test('bestätigt ausschließlich die zugehörige Lobby-Anfrage einschließlich fachlicher Fehler', () => {
  const { context, users, now } = setup(), sent = [];
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(config('antwort'));
  const session = lobbySession(context, users[1], 'antwort', { sendEvent: (type, data) => sent.push({ type, data }) });
  lobby.onEventReceived(users[1], 'hog:lobby:antwort:join', { id: 'weg', requestId: 'anfrage-1' }, session);
  const failed = sent.find((entry) => entry.type === 'hog:lobby:antwort:result');
  assert.equal(failed.data.requestId, 'anfrage-1'); assert.equal(failed.data.ok, false); assert.ok(failed.data.message);
  sent.length = 0;
  lobby.onEventReceived(users[1], 'hog:lobby:antwort:create', { requestId: 'anfrage-2' }, session);
  const success = sent.find((entry) => entry.type === 'hog:lobby:antwort:result');
  assert.equal(success.data.requestId, 'anfrage-2'); assert.equal(success.data.ok, true);
  assert.ok(sent.filter((entry) => entry.type.endsWith(':state')).every((entry) => !entry.data.requestId));
  lobby.dispose();
});

test('lässt einen bereits geschlossenen Spielstart-Frame keine erfolgreiche Partie stören', () => {
  const { context, users, now } = setup(), settings = config('geschlossen');
  let closed = false;
  settings.onCreate = () => { closed = true; return true; };
  const lobby = context.HOG.core.createLobbyFactory({ now, userFor: (id) => users[id] }).create(settings);
  const session = lobbySession(context, users[1], 'geschlossen', { sendEvent() { if (closed) { throw new Error('Sitzung geschlossen'); } } });
  assert.doesNotThrow(() => lobby.onEventReceived(users[1], 'hog:lobby:geschlossen:create', { requestId: 'start' }, session));
  assert.equal(closed, true); lobby.dispose();
});
