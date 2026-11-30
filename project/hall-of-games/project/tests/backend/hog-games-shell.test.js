const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installViews } = require('../support/backend-views');

function load(area, file, context) { if ((file.endsWith('Overlay.js') || file === 'HogOpenLobbyOverview.js') && context.__views) { context.__views.attach(context.__viewUser); } vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', area, file), 'utf8'), context, { filename: file }); }
function setup() {
  const fakes = { sent: [], replaced: [] };
  const persistence = { value: undefined, getObject: (key, fallback) => persistence.value === undefined ? fallback : persistence.value, setObject: (key, value) => { persistence.value = value; } };
  function HTMLFile(pathname, data) { this.path = pathname; this.data = data; }
  const context = {
    HOG: { version: '0.5', core: { getChannelColours: () => ({ ground: '#112233' }), assetPath: (pathname) => pathname, assetRevisionFor: (pathname) => pathname, htmlFile: (pathname, data) => new HTMLFile(pathname, data) }, game: {}, ui: {} }, HTMLFile,
    KnuddelsServer: { getChannel: () => ({ getChannelName: () => '/Hall of Games' }) },
    AppViewMode: { Headerbar: 'headerbar', Overlay: 'overlay', Popup: 'popup' },
    AppContent: {
      headerbarContent(file, height) { return { file, height, setResponsive(value) { this.responsive = value; } }; },
      overlayContent(file, width, height) { return { file, width, height, setResponsive(value) { this.responsive = value; } }; },
      popupContent(file, width, height) { return { file, width, height, popup: true, setResponsive(value) { this.responsive = value; } }; }
    }
  };
  const user = {
    getUserId: () => 1, getNick: () => 'Alex', canShowAppViewMode: () => true, canSendAppContent: () => true,
    getPersistence: () => persistence,
    getAppContentSession: (mode) => fakes.sessions && fakes.sessions[mode],
    sendAppContent: (content) => { fakes.sent.push(content); return { kind: 'session' }; }
  };
  const views = installViews(context); context.__views = views; context.__viewUser = user;
  return { context, fakes, user, persistence, views };
}

test('öffnet die Spieleliste erst über den zentrierten Kopfbereich', () => {
  const { context, fakes, user } = setup();
  load('core', 'HogGameCatalog.js', context); load('core', 'HogGameFavorites.js', context); load('ui', 'HogGamesHeader.js', context);
  const catalog = context.HOG.game.createGameCatalog({ list: () => [{ id: 'billiard' }], has: () => true, open: () => {} });
  const header = context.HOG.ui.createGamesHeader(catalog, context.HOG.game.createGameFavorites(catalog));
  header.showTab(user);
  assert.equal(fakes.sent[0].file.path, 'games-hub.html'); assert.equal(fakes.sent[0].file.data.catalogOpen, false);
  assert.deepEqual(fakes.sent[0].file.data.catalog.games, [{ id: 'billiard' }]);
  assert.equal(fakes.sent[0].height, 160); assert.equal(fakes.sent[0].file.data.channelName, undefined);
  fakes.sessions = { headerbar: { getAppContent: () => ({ getHTMLFile: () => ({ getAssetPath: () => 'games-hub.html' }), replaceWithAppContent: (content) => fakes.replaced.push(content) }) } };
  header.showHub(user);
  assert.equal(fakes.replaced[0].file.path, 'games-hub.html');
  assert.equal(fakes.replaced[0].file.data.catalogOpen, true); assert.equal(fakes.replaced[0].height, 160);
});

test('wechselt die Katalogansicht über die auslösende Sitzung ohne Headerbar-Ersatz', () => {
  const { context, fakes, user } = setup(), events = [];
  load('core', 'HogGameCatalog.js', context); load('core', 'HogGameFavorites.js', context); load('ui', 'HogGamesHeader.js', context);
  const catalog = context.HOG.game.createGameCatalog({ list: () => [{ id: 'billiard' }], has: () => true, open: () => {} });
  const header = context.HOG.ui.createGamesHeader(catalog, context.HOG.game.createGameFavorites(catalog));
  fakes.sessions = { headerbar: { getAppContent: () => ({ getHTMLFile: () => ({ getAssetPath: () => 'games-hub.html' }), replaceWithAppContent: (content) => fakes.replaced.push(content) }), sendEvent: (type, data) => events.push({ type, data }) } };
  header.showHub(user, 'all'); header.switchView(fakes.sessions.headerbar, 'favourites');
  assert.equal(header.isHubSession(fakes.sessions.headerbar), true); assert.equal(fakes.replaced.length, 1); assert.deepEqual(events, [{ type: 'hog:games:view', data: { view: 'favourites' } }]);
});

test('schaltet auch ältere Katalog-Schalter über die offene Hub-Sitzung um', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogEventRouter.js'), 'utf8');
  assert.match(source, /function showCatalog\(user, session, view\).*isHubSession\(session\).*switchView\(session, view\)/);
  assert.match(source, /hog:show-games'.*showCatalog\(user, session, 'all'\)/);
  assert.match(source, /hog:show-favourites'.*showCatalog\(user, session, 'favourites'\)/);
});

test('wechselt erst nach erfolgreichem Öffnen in die gewählte Spiellobby', () => {
  const { context, user } = setup(), calls = [], next = {};
  load('core', 'HogEventRouter.js', context);
  let result = next;
  const route = context.HOG.core.createEventRouter({ registry: { closeLobbies(who, keep) { assert.equal(who, user); assert.equal(keep, next); calls.push('close'); } }, catalog: { open(who, gameId) { assert.equal(who, user); assert.equal(gameId, 'knuno'); calls.push('open'); return result; } } });
  route(user, 'hog:open-game', { gameId: 'knuno' }, {}); assert.deepEqual(calls, ['open', 'close']);
  calls.length = 0; result = null;
  route(user, 'hog:open-game', { gameId: 'knuno' }, {}); assert.deepEqual(calls, ['open']);
});

test('hält den Plattform-Bootstrap auf das zwingend Nötige begrenzt', () => {
  const main = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'main.js'), 'utf8');
  const application = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogApplicationComposition.js'), 'utf8');
  assert.match(main, /var App = \{ chatCommands: \{\} \}/); assert.match(main, /require\('server\/core\/HogApplication\.js'\)/); assert.match(main, /createApplication\(App\)\.install\(\)/);
  assert.ok(main.length < 500);
  assert.match(application, /createLifecycle\(dependencies\)/); assert.match(application, /createEventRouter\(dependencies\)/); assert.doesNotMatch(application, /function onEvent\(/);
  assert.match(application, /gameAccess\.setChangedListener\(function \(game, locked\) \{ newsletter\.publish\('service'/); assert.match(application, /HOG\.core\.showHeaderForPresentUsers/);
  assert.match(application, /installAvailableGames\(registry, \{ lobbyFactory: lobbyFactory, settings: settings, soloStats: soloStats, testMode: testMode, results: results, presence: presence \}\)/);
  assert.doesNotMatch(application, /server\/games\//);
});

test('deaktiviert Plattform-Autoupdates und behält den manuellen Updateweg ohne Prüfintervall', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend'), application = fs.readFileSync(path.join(root, 'core', 'HogApplicationComposition.js'), 'utf8'), lifecycle = fs.readFileSync(path.join(root, 'core', 'HogLifecycle.js'), 'utf8'), config = fs.readFileSync(path.join(root, 'app.config'), 'utf8');
  assert.match(config, /^autoUpdate = false$/m); assert.doesNotMatch(application, /HogUpdateMonitor/); assert.doesNotMatch(lifecycle, /updates\./); assert.equal(fs.existsSync(path.join(root, 'core', 'HogUpdateMonitor.js')), false);
});

test('fordert Updates ausschließlich auf ausdrücklichen AppManager-Befehl an', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend');
  const application = fs.readFileSync(path.join(root, 'core', 'HogApplicationComposition.js'), 'utf8');
  const updater = fs.readFileSync(path.join(root, 'core', 'HogAppUpdate.js'), 'utf8');
  assert.match(application, /app\.chatCommands\.update = function \(user\) \{ updater\.request\(user\); \}/); assert.doesNotMatch(application, /app\.chatCommands\.hogupdate/);
  assert.match(updater, /user\.isAppManager/); assert.match(updater, /getRootInstance\(\)/); assert.match(updater, /instance\.updateApp\(/);
  assert.doesNotMatch(updater, /setInterval|setTimeout/);
});

test('lädt gemeinsame Billardtechnik nur einmal und hält den App-Einstieg schlank', () => {
  const backend = path.resolve(__dirname, '..', '..', 'src', 'backend');
  const packages = fs.readFileSync(path.join(backend, 'core', 'HogAvailableGames.js'), 'utf8');
  const poolShared = fs.readFileSync(path.join(backend, 'shared', 'pool', 'HogPoolShared.js'), 'utf8');
  const billiard = fs.readFileSync(path.join(backend, 'games', 'billiard', 'HogBilliardGame.js'), 'utf8');
  const fourKnuddel = fs.readFileSync(path.join(backend, 'games', 'four-knuddel', 'HogFourKnuddelGame.js'), 'utf8');
  const knuddelmory = fs.readFileSync(path.join(backend, 'games', 'knuddelmory', 'HogKnuddelmoryGame.js'), 'utf8');
  assert.match(packages, /HogPoolShared\.js/); assert.match(packages, /HogBilliardGame\.js/); assert.match(packages, /HogFourKnuddelGame\.js/); assert.match(packages, /HogKnuddelmoryGame\.js/);
  assert.match(packages, /installAvailableGames/); assert.match(packages, /gamePackage\.create\(shared\)/);
  assert.match(poolShared, /HogPoolLobby\.js/); assert.match(poolShared, /HogPoolEvents\.js/);
  assert.match(billiard, /EightBallMatch\.js/); assert.doesNotMatch(billiard, /HogPoolLobby\.js/);
  assert.match(fourKnuddel, /FourKnuddelMatch\.js/); assert.match(fourKnuddel, /HogFourKnuddelLobby\.js/);
  assert.match(knuddelmory, /KnuddelmoryMotifs\.js/); assert.match(knuddelmory, /KnuddelmoryMatch\.js/); assert.match(knuddelmory, /HogKnuddelmoryLobby\.js/);
});

test('lädt die Billardvarianten als Pakete, aber nur Billard als Katalogeintrag', () => {
  const backend = path.resolve(__dirname, '..', '..', 'src', 'backend');
  const clientGames = path.resolve(__dirname, '..', '..', 'src', 'client', 'games');
  const packages = fs.readFileSync(path.join(backend, 'core', 'HogAvailableGames.js'), 'utf8');
  const expected = ['billiard', 'dame', 'domino', 'four-knuddel', 'halma', 'knack', 'knuddel-aergere-dich-nicht', 'knuddelcode', 'knuddelgans', 'knuddelkaestchen', 'knuddelkatapult', 'knuddelkreuz', 'knuddelleiter', 'knuddelmeister', 'knuddelmerkmale', 'knuddelminen', 'knuddelmory', 'knuddelmuehle', 'knuddelnetz', 'knuddelpfade', 'knuddelpoker', 'knuddelrennen', 'knuddelturm', 'knuddelzehn', 'knuffeln', 'knuno', 'mau-mau', 'nine-ball', 'reversi', 'schach', 'snooker', 'speedball'];
  const registered = Array.from(packages.matchAll(/require\('server\/games\/([^/]+)\/Hog[^']+Game\.js'\)/g), (match) => match[1]).sort();
  const clientPackages = fs.readdirSync(clientGames, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  assert.deepEqual(registered, expected);
  assert.deepEqual(clientPackages, expected);
  assert.match(packages, /require\('server\/games\/nine-ball\/HogNineBallGame\.js'\)/);
  assert.match(packages, /require\('server\/games\/snooker\/HogSnookerGame\.js'\)/);
  assert.match(packages, /require\('server\/games\/speedball\/HogSpeedballGame\.js'\)/);
  assert.match(packages, /require\('server\/games\/reversi\/HogReversiGame\.js'\)/);
  assert.match(packages, /require\('server\/games\/knuddelkreuz\/HogKnuddelkreuzGame\.js'\)/);
  assert.doesNotMatch(packages.slice(packages.indexOf('HOG.core.installAvailableGames')), /HOG\.games\.nineBall|HOG\.games\.snooker/);
  expected.forEach((gameId) => {
    const gameFiles = fs.readdirSync(path.join(backend, 'games', gameId));
    assert.ok(gameFiles.some((file) => /^Hog.+Game\.js$/.test(file)), gameId + ' braucht ein Backend-Spielpaket');
    assert.ok(fs.existsSync(path.join(clientGames, gameId, 'index.html')), gameId + ' braucht eine Spielansicht');
  });
});

test('öffnet 4 Knuddel erst beim Partiestart als eigenes Popup', () => {
  const { context, fakes, user } = setup(); let removed = false; const lobby = { getUser: () => user, getAppViewMode: () => 'overlay', remove: () => { removed = true; } }; fakes.sessions = { overlay: lobby };
  context.__views.bind(user, lobby, 'lobby:four-knuddel');
  load('games/four-knuddel/ui', 'HogFourKnuddelOverlay.js', context);
  context.HOG.ui.createFourKnuddelOverlay().openGame(lobby, { matchId: 'test-match' });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [860, 650]);
  assert.equal(fakes.sent[0].popup, true); assert.equal(removed, true);
});

test('öffnet den Tisch erst beim Partiestart als eigenes Popup', () => {
  const { context, fakes, user } = setup();
  load('shared/pool/ui', 'HogPoolOverlay.js', context);
  const overlay = context.HOG.ui.createPoolOverlay();
  let removed = false;
  const lobby = { getUser: () => user, getAppViewMode: () => 'overlay', remove: () => { removed = true; } };
  context.__views.bind(user, lobby, 'lobby:billiard');
  overlay.openTable(lobby, { matchId: 'pool-test' });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [900, 600]);
  assert.equal(fakes.sent[0].file.path, 'games/billiard/index.html');
  assert.equal(fakes.sent[0].popup, true); assert.equal(removed, true);
});

test('öffnet Knuffeln aus der Lobby-Sitzung als eigenes Popup', () => {
  const { context, fakes, user } = setup(); let removed = false; const lobby = { getUser: () => user, getAppViewMode: () => 'overlay', remove: () => { removed = true; } }; fakes.sessions = { overlay: lobby };
  context.__views.bind(user, lobby, 'lobby:knuffeln');
  load('games/knuffeln/ui', 'HogKnuffelnOverlay.js', context);
  context.HOG.ui.createKnuffelnOverlay().openGame(lobby, { matchId: 'test-match' });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [920, 720]);
  assert.equal(fakes.sent[0].file.path, 'games/knuffeln/index.html');
  assert.equal(fakes.sent[0].popup, true); assert.equal(removed, true);
});

test('öffnet Knuffeln für drei Spieler groß und responsiv', () => {
  const { context, fakes, user } = setup();
  load('games/knuffeln/ui', 'HogKnuffelnOverlay.js', context);
  context.HOG.ui.createKnuffelnOverlay().openGame({ getUser: () => user }, { matchId: 'test-3', playerCount: 3 });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [1000, 920]);
  assert.equal(fakes.sent[0].responsive, true);
});

test('öffnet Knuddelpoker flexibel genug für die seitliche Würfelablage', () => {
  const { context, fakes, user } = setup();
  load('games/knuddelpoker/ui', 'HogKnuddelpokerOverlay.js', context);
  context.HOG.ui.createKnuddelpokerOverlay().openGame({ getUser: () => user }, { matchId: 'test-2', playerCount: 2 });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [1000, 840]); assert.equal(fakes.sent[0].responsive, true);
  fakes.sent.length = 0;
  context.HOG.ui.createKnuddelpokerOverlay().openGame({ getUser: () => user }, { matchId: 'test-3', playerCount: 3 });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [1000, 900]); assert.equal(fakes.sent[0].responsive, true);
});

test('begrenzt auch Knuddelzehn auf die maximale Popup-Breite', () => {
  const { context, fakes, user } = setup();
  load('games/knuddelzehn/ui', 'HogKnuddelzehnOverlay.js', context);
  context.HOG.ui.createKnuddelzehnOverlay().openGame({ getUser: () => user }, { matchId: 'test-3', playerCount: 3 });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [1000, 840]); assert.equal(fakes.sent[0].responsive, true);
});

test('öffnet Knuddelpärchen als großes, responsives Popup', () => {
  const { context, fakes, user } = setup(); let removed = false; const lobby = { getUser: () => user, getAppViewMode: () => 'overlay', remove: () => { removed = true; } }; fakes.sessions = { overlay: lobby };
  context.__views.bind(user, lobby, 'lobby:knuddelmory');
  load('games/knuddelmory/ui', 'HogKnuddelmoryOverlay.js', context);
  context.HOG.ui.createKnuddelmoryOverlay().openGame(lobby, { matchId: 'test-match' });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [900, 740]);
  assert.equal(fakes.sent[0].popup, true); assert.equal(fakes.sent[0].responsive, true); assert.equal(removed, true);
});

test('öffnet Schach innerhalb der Popup-Breitenbegrenzung', () => {
  const { context, fakes, user } = setup(); let removed = false; const lobby = { getUser: () => user, getAppViewMode: () => 'overlay', remove: () => { removed = true; } }; fakes.sessions = { overlay: lobby };
  context.__views.bind(user, lobby, 'lobby:schach');
  load('games/schach/ui', 'HogSchachOverlay.js', context);
  context.HOG.ui.createSchachOverlay().openGame(lobby, { matchId: 'test-match' });
  assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [1000, 920]);
  assert.equal(fakes.sent[0].popup, true); assert.equal(fakes.sent[0].responsive, true); assert.equal(removed, true);
});

test('entfernt eine beim Popup-Wechsel bereits geschlossene Lobby nicht erneut', () => {
  const { context, user } = setup(); let removed = false;
  const lobby = { getUser: () => user, getAppViewMode: () => 'overlay', remove: () => { removed = true; } };
  load('games/knack/ui', 'HogKnackOverlay.js', context);
  context.HOG.ui.createKnackOverlay().openGame(lobby, { matchId: 'test-match' });
  assert.equal(removed, false);
});

test('der Spielkatalog oeffnet nur registrierte Spiele', () => {
  const { context, user } = setup(); let opened = 0;
  load('core', 'HogGameCatalog.js', context);
  const catalog = context.HOG.game.createGameCatalog({ list: () => [{ id: 'billiard', title: 'Billard' }, { id: 'four-knuddel', title: '4-Knuddel-Gewinnt' }], has: (id) => id === 'billiard' || id === 'four-knuddel', open: (user, id) => { if (id !== 'unbekannt') { opened += 1; } } });
  assert.equal(catalog.list()[0].title, 'Billard');
  assert.equal(catalog.list()[1].title, '4-Knuddel-Gewinnt');
  catalog.open(user, 'unbekannt'); catalog.open(user, 'billiard'); catalog.open(user, 'four-knuddel');
  assert.equal(opened, 2);
});

test('blendet als verborgen markierte Spiele aus dem Katalog aus', () => {
  const { context, user } = setup(); let opened = false;
  load('core', 'HogGameCatalog.js', context);
  const catalog = context.HOG.game.createGameCatalog({ list: () => [{ id: 'billiard', title: 'Billard' }, { id: 'knuddelturm', title: 'Knuddelturm', hidden: true }], has: () => true, open: () => { opened = true; } });
  assert.deepEqual(catalog.list().map((game) => game.id), ['billiard']);
  assert.equal(catalog.open(user, 'knuddelturm'), null); assert.equal(opened, false);
});

test('liefert den Spielkatalog erst nach der Client-Bereitschaft aus', () => {
  const { context, user } = setup(); const sent = [];
  load('core', 'HogGameCatalog.js', context); load('core', 'HogGameFavorites.js', context); load('ui', 'HogGamesHeader.js', context);
  const catalog = context.HOG.game.createGameCatalog({ list: () => [{ id: 'billiard' }], has: (id) => id === 'billiard', open: () => {} });
  const favorites = context.HOG.game.createGameFavorites(catalog);
  favorites.toggle(user, 'billiard');
  assert.equal(context.HOG.ui.createGamesHeader(catalog, favorites).sendCatalog(user, { sendEvent: (type, data) => sent.push({ type, data }) }), true);
  assert.equal(sent[0].type, 'hog:games:catalog'); assert.equal(sent[0].data.games[0].id, 'billiard'); assert.deepEqual(sent[0].data.favourites, ['billiard']); assert.equal(sent[0].data.colours.ground, '#112233');
});

test('speichert nur bekannte Spiele als Favoriten pro Nutzer', () => {
  const { context, user, persistence } = setup();
  load('core', 'HogGameCatalog.js', context); load('core', 'HogGameFavorites.js', context);
  const catalog = context.HOG.game.createGameCatalog({ list: () => [{ id: 'billiard' }, { id: 'four-knuddel' }], has: (id) => id === 'billiard' || id === 'four-knuddel', open: () => {} });
  const favorites = context.HOG.game.createGameFavorites(catalog);
  assert.deepEqual(favorites.toggle(user, 'billiard'), ['billiard']);
  assert.deepEqual(persistence.value, ['billiard']);
  assert.deepEqual(favorites.toggle(user, 'unbekannt'), ['billiard']);
  assert.deepEqual(favorites.toggle(user, 'billiard'), []);
});

test('routet nur registrierte Spielpräfixe und zählt aktive Partien', () => {
  const { context } = setup(), received = [], left = [];
  load('core', 'HogGameRegistry.js', context);
  const registry = context.HOG.core.createGameRegistry();
  registry.register({ id: 'test', eventPrefixes: ['hog:test:'], onEventReceived: (user, type) => received.push(type), onUserLeft: () => left.push(true), activeGameCount: () => 2 });
  assert.equal(registry.onEventReceived({}, 'hog:unknown:event'), false);
  assert.equal(registry.onEventReceived({}, 'hog:test:event'), true);
  registry.onUserLeft({});
  assert.deepEqual(received, ['hog:test:event']);
  assert.equal(left.length, 1);
  assert.equal(registry.activeGameCount(), 2);
  assert.equal(registry.hasActiveGames(), true);
});

test('leitet Katalog, Lobby-Rangliste, Routing und Lebenszyklus aus einem Spiel-Descriptor ab', () => {
  const { context, user } = setup(), calls = []; context.__views.attach(user);
  load('core', 'HogGameRegistry.js', context); const registry = context.HOG.core.createGameRegistry();
  registry.register({ id: 'test', catalog: { id: 'test', title: 'Test', subtitle: '1 gegen 1', description: 'Testspiel', icon: 'game-fallback' }, eventPrefixes: ['hog:test:'], lobby: { open: () => calls.push('open'), close: () => calls.push('close'), joinFromLink: (user, lobbyId) => { calls.push('join:' + lobbyId); return { joined: true }; }, leaderboard: () => [{ nick: 'Alex', wins: 2 }] }, onEventReceived: () => calls.push('event'), onUserLeft: () => calls.push('left'), activeGameCount: () => 1, drain: () => calls.push('drain'), notifyShutdown: () => calls.push('shutdown') });
  assert.equal(registry.list()[0].id, 'test'); assert.equal(registry.has('test'), true); registry.open(user, 'test'); assert.deepEqual(registry.joinLobby(user, 'test', 'test-1'), { joined: true }); registry.onEventReceived({}, 'hog:test:go'); registry.closeLobbies({}); registry.beginDrain(); registry.notifyShutdown();
  assert.deepEqual(registry.leaderboards(), { test: [{ nick: 'Alex', wins: 2 }] }); assert.deepEqual(registry.playedGameIds({}), []); assert.deepEqual(calls, ['open', 'join:test-1', 'event', 'close', 'drain', 'shutdown']);
});

test('bündelt öffentliche Partien und nur für die jeweilige Person sichtbare Einladungen', () => {
  const { context, user } = setup();
  load('core', 'HogGameRegistry.js', context);
  const registry = context.HOG.core.createGameRegistry();
  const publicEntry = { id: 'schach-1', private: false, ownerNick: 'Alex', players: ['Alex'], playerCount: 1, maxPlayers: 2, timeout: true }, invitation = { id: 'schach-2', private: true, ownerNick: 'Alex', players: ['Alex'], playerCount: 1, maxPlayers: 2 };
  registry.register({ id: 'schach', catalog: { title: 'Schach', icon: 'game-fallback' }, lobby: { getOpenGames: (viewer) => viewer === user ? [publicEntry, invitation] : [publicEntry] } });
  assert.deepEqual(registry.openLobbies({}), [{ id: 'schach-1', gameId: 'schach', title: 'Schach', icon: 'game-fallback', ownerNick: 'Alex', players: ['Alex'], playerCount: 1, maxPlayers: 2, timeout: true, private: false, variant: undefined, own: undefined }]);
  assert.deepEqual(registry.openLobbies(user).map((entry) => [entry.id, entry.private]), [['schach-1', false], ['schach-2', true]]);
});

test('liefert den Lobby-Zähler an die Kopfzeile und öffnet die Live-Übersicht', () => {
  const { context, fakes, user } = setup(), events = [];
  context.HOG.core.publishSessionState = () => 0;
  context.HOG.core.showHeaderForPresentUsers = () => 0;
  const registry = { openLobbies: () => [{ id: 'schach-1' }], joinLobby: () => ({ joined: true }) };
  const header = { isHubSession: (session) => session === fakes.sessions.headerbar };
  fakes.sessions = { headerbar: { sendEvent: (type, data) => events.push({ type, data }) } };
  load('ui', 'HogOpenLobbyOverview.js', context);
  const overview = context.HOG.ui.createOpenLobbyOverview(registry, header);
  overview.onEventReceived(user, 'hog:open-lobbies:ready', {}, fakes.sessions.headerbar);
  assert.deepEqual(events, [{ type: 'hog:open-lobbies:count', data: { count: 1 } }]);
  overview.open(user);
  assert.equal(fakes.sent[0].file.path, 'open-lobbies.html'); assert.deepEqual([fakes.sent[0].width, fakes.sent[0].height], [580, 430]);
});

test('registriert den Beitrittsbefehl für öffentliche Lobby-Links', () => {
  const application = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogApplicationComposition.js'), 'utf8');
  assert.match(application, /app\.chatCommands\.join = joinLobby/);
  assert.match(application, /registry\.joinLobby\(user, parts\[0\], parts\[1\]\)/);
});

test('schützt Editor und Speichern der Gewinnmeldungen serverseitig durch AppManager-Rechte', () => {
  const { context, fakes, user } = setup(), privateMessages = [], events = [];
  const results = { templates: () => ['🏆 {{game}} {{winner}}{{score}}', '🎉 {{game}} {{winner}}{{score}}', '🌟 {{game}} {{winner}}{{score}}'], preview: () => [{ title: 'Variante 1', text: 'Knack: Alex' }], saveTemplates: (templates) => ({ templates }) };
  const greetings = { templates: () => ({ day: ['Hallo {nick}', 'Hallo {nick}', 'Hallo {nick}', 'Hallo {nick}', 'Hallo {nick}'] }), saveTemplates: (templates) => ({ templates }) };
  context.KnuddelsServer.getDefaultBotUser = () => ({ sendPrivateMessage: (text) => privateMessages.push(text) });
  user.isAppManager = () => false;
  load('ui', 'HogResultAnnouncementOverlay.js', context);
  const overlay = context.HOG.ui.createResultAnnouncementOverlay(results, greetings);
  assert.equal(overlay.open(user), null); assert.match(privateMessages[0], /nur für AppManager/);
  assert.equal(overlay.save(user, { templates: [] }), false);
  user.isAppManager = () => true;
  user.sendAppContent = (content) => { fakes.sent.push(content); return { sendEvent: (type, data) => events.push({ type, data }) }; };
  assert.ok(overlay.open(user)); assert.equal(fakes.sent[0].file.path, 'result-announcements.html');
  assert.equal(overlay.save(user, { templates: results.templates() }), true);
  assert.equal(overlay.save(user, { kind: 'greeting', templates: greetings.templates() }), true);
  assert.equal(events[0].type, 'hog:result-announcements:state');
});

test('bündelt Gewinn- und Begrüßungstexte im geschützten HOG-Popup', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend');
  const application = fs.readFileSync(path.join(root, 'core', 'HogApplicationComposition.js'), 'utf8');
  const router = fs.readFileSync(path.join(root, 'core', 'HogEventRouter.js'), 'utf8');
  assert.doesNotMatch(application, /app\.chatCommands\.hogmeldungen/);
  assert.match(application, /app\.chatCommands\.hogpay = function \(user, params\) \{ emergencyPayout\.command\(user, params\); \}/); assert.match(application, /createGameAccessOverlay\(\{ gameAccess: gameAccess, accessAnnouncements: accessAnnouncements, lobbyAnnouncement: announcements, catalog: catalog, testMode: testMode, season: season, donation: donation, reserve: reserve, results: results, greeting: greeting/); assert.match(application, /newsletter: newsletter/);
  assert.match(router, /hog:access:.*accessOverlay\.onEventReceived\(user, type, data, session\)/);
});

test('öffnet die Spielerhilfe aus einer Spielansicht ohne Verwaltungsbefehle', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend');
  const application = fs.readFileSync(path.join(root, 'core', 'HogApplicationComposition.js'), 'utf8');
  const router = fs.readFileSync(path.join(root, 'core', 'HogEventRouter.js'), 'utf8');
  assert.match(application, /createMenuOverlay\(catalog, settings, reports, rankings, newsletter, season, donation\)/);
  assert.match(application, /createSeasonDonation\(null, prizePool\)/);
  assert.doesNotMatch(router, /hog:player-help/);
});

test('hält konkrete Spielanleitungen in ihren Spielpaketen', () => {
  const root = path.resolve(__dirname, '..', '..', 'src', 'backend');
  const guides = [['billiard', 'HogBilliardGame.js', 'HogBilliardGuide.js'], ['four-knuddel', 'HogFourKnuddelGame.js', 'HogFourKnuddelGuide.js'], ['halma', 'HogHalmaGame.js', 'HalmaGuide.js'], ['knack', 'HogKnackGame.js', 'HogKnackGuide.js'], ['knuddel-aergere-dich-nicht', 'HogKnuddelAergereDichNichtGame.js', 'HogKnuddelAergereDichNichtGuide.js'], ['knuddelcode', 'HogKnuddelcodeGame.js', 'HogKnuddelcodeGuide.js'], ['knuddelkaestchen', 'HogKnuddelkaestchenGame.js', 'HogKnuddelkaestchenGuide.js'], ['knuddelpfade', 'HogKnuddelpfadeGame.js', 'HogKnuddelpfadeGuide.js'], ['knuddelminen', 'HogKnuddelminenGame.js', 'HogKnuddelminenGuide.js'], ['knuddelmory', 'HogKnuddelmoryGame.js', 'HogKnuddelmoryGuide.js'], ['knuddelmuehle', 'HogKnuddelmuehleGame.js', 'HogKnuddelmuehleGuide.js'], ['knuffeln', 'HogKnuffelnGame.js', 'HogKnuffelnGuide.js'], ['knuno', 'HogKnunoGame.js', 'HogKnunoGuide.js'], ['reversi', 'HogReversiGame.js', 'HogReversiGuide.js'], ['schach', 'HogSchachGame.js', 'HogSchachGuide.js']];
  const application = fs.readFileSync(path.join(root, 'core', 'HogApplicationComposition.js'), 'utf8');
  assert.doesNotMatch(application, /Hog(?:Board|Table)GameGuides/);
  guides.forEach(([game, entry, guide]) => {
    assert.ok(fs.existsSync(path.join(root, 'games', game, 'ui', guide)), guide);
    assert.match(fs.readFileSync(path.join(root, 'games', game, entry), 'utf8'), new RegExp("require\\('server/games/" + game + '/ui/' + guide.replace('.', '\\.') + "'\\)"));
  });
});
