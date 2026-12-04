// Stufe 1: gemeinsamer Lobby-Baustein aller Mehrspielerspiele (offene Partien, Einladungen, Farben, Statistik, Sperrmodus).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, plain } = require('../hilfen/backend');
const { installViews, lobbySession } = require('../hilfen/backend-views');

const LOBBY = ['HogLobbyGames', 'HogGameStats', 'HogSessionPublisher', 'HogLobbyAnnouncement', 'HogLobbyPresentation', 'HogLobbyPanelContent', 'HogLobbyPresence', 'HogLobbyStatePublisher', 'HogLobbyOverlay', 'HogLobbyFactory']
  .map(name => 'core/' + name + '.js');

function player(userId, nick) {
  const data = {}, numbers = {};
  return { getUserId: () => userId, getNick: () => nick, getProfileLink: text => text,
    getPersistence: () => ({ getObject: (key, fallback) => data[key] || fallback, setObject: (key, value) => { data[key] = value; }, setNumber: (key, value) => { numbers[key] = value; }, number: key => numbers[key] || 0 }) };
}

function setup() {
  let time = 0;
  const users = { 1: player(1, 'Alex'), 2: player(2, 'Bea'), 3: player(3, 'Chris') };
  const globals = {
    KnuddelsServer: { getUser: id => users[id], getFullImagePath: asset => 'https://hog.example/' + asset, getDefaultBotUser: () => ({ sendPublicMessage() {} }) },
    UserPersistenceNumbers: { getSortedEntries: key => Object.values(users).map(user => ({ getUser: () => user, getValue: () => user.getPersistence().number(key) }))
      .filter(entry => entry.getValue()).sort((a, b) => b.getValue() - a.getValue()) },
    setInterval: () => ({ unref() {} }), clearInterval() {},
  };
  const { context, load } = loadBackend([], { core: [], globals });
  context.HOG.version = '1.0';
  Object.assign(context.HOG.core, { getChannelColours: () => ({ ground: '#112233', ink: '#ffffff' }), assetPath: file => file, htmlFile: (file, data) => ({ file, data }) });
  const views = installViews(context); Object.values(users).forEach(views.attach);
  LOBBY.forEach(load);
  const now = () => time;
  return { context, core: context.HOG.core, users, now, advance: ms => { time += ms; }, lobby: (settings, extra = {}) => context.HOG.core.createLobbyFactory({ now, userFor: id => users[id], ...extra }).create(settings) };
}

const config = gameId => ({ gameId, title: gameId, icon: 'game-fallback', image: 'assets/game-art/test.jpg', subtitle: 'Test', roles: ['Rot', 'Gelb'],
  options: [{ id: 'ranked', label: 'Wertung', type: 'toggle', default: true }], minPlayers: 2, maxPlayers: 2 });

test('startet eine offene Partie beim Beitritt und verhindert doppeltes Erstellen sowie den eigenen Beitritt', () => {
  const { core, users, now } = setup(), games = core.createLobbyGames(config('spiel-a'), now);
  assert.equal(games.create(users[1], {}).entry.ownerNick, 'Alex');
  assert.match(games.create(users[1], {}).error, /bereits eine offene/);
  assert.match(games.join(users[1], 'spiel-a-1').error, /eigenen Spiel/);
  assert.equal(games.join(users[2], 'spiel-a-1').started.players.length, 2);
  assert.equal(games.isActive(1), true);
  assert.match(games.create(users[1], {}).error, /laufenden Partie/);
});

test('reserviert persönliche Farben serverseitig und zeigt private Partien nur den Eingeladenen', () => {
  const { core, users, now } = setup(), settings = config('farben');
  settings.options.push({ id: 'colour', label: 'Dein Knuddel', values: ['red', 'yellow', 'blue'], default: 'red', perPlayer: true });
  const games = core.createLobbyGames(settings, now);
  games.create(users[1], { options: { colour: 'blue' } });
  assert.match(games.join(users[2], 'farben-1', { options: { colour: 'blue' } }).error, /bereits reserviert/);
  const started = games.join(users[2], 'farben-1', { options: { colour: 'yellow' } }).started;
  assert.deepEqual(plain(started.players.map(entry => entry.options.colour)), ['blue', 'yellow']);
  const invitations = core.createLobbyGames(config('privat'), now);
  invitations.create(users[1], { private: true, invitedNick: 'Bea' });
  assert.deepEqual([invitations.list(users[2]).length, invitations.list(users[3]).length], [1, 0]);
  assert.match(invitations.join(users[3], 'privat-1').error, /private Spiel/);
});

test('lässt offene Partien verfallen, bricht sie beim Verlassen ab und trennt Lobby-Instanzen', () => {
  const { core, users, now, advance } = setup(), games = core.createLobbyGames(config('spiel-a'), now), other = core.createLobbyGames(config('spiel-b'), now);
  games.create(users[1], {}); advance(600000);
  assert.equal(games.expire(now()), true); assert.match(games.join(users[2], 'spiel-a-1').error, /nicht mehr verfügbar/);
  games.create(users[1], {}); other.create(users[2], {});
  assert.equal(games.onUserLeft(users[1]), true);
  assert.equal(games.list(users[3]).length, 0); assert.equal(other.list(users[3])[0].ownerNick, 'Bea');
  for (let index = 0; index < 22; index += 1) games.create(player(index + 10, 'Spieler' + index), {});
  assert.equal(games.list(users[3]).length, 20);
});

test('wertet Statistik und Rangliste getrennt je Spiel und nur für Partien gegen Menschen', () => {
  const { core, users, lobby } = setup(), stats = core.createGameStats(id => users[id]), spiel = lobby(config('spiel-a'), { stats });
  stats.recordResult('spiel-b', 2, 1, true);
  spiel.recordResult(1, 'computer-1', false, { computer: true, players: [{ id: '1' }, { id: 'computer-1', computer: true }] });
  assert.equal(stats.forUser(users[1], 'spiel-a').games, 0); assert.equal(spiel.playedBy(users[1]), false);
  spiel.recordResult(1, 2, false, { players: [{ id: '1' }, { id: '2' }] });
  assert.deepEqual(plain(stats.forUser(users[1], 'spiel-a')), { games: 1, wins: 1, draws: 0, humanGames: 1 });
  assert.deepEqual(plain(stats.forUser(users[1], 'spiel-b')), { games: 1, wins: 0, draws: 1, humanGames: 1 });
  assert.equal(stats.leaderboard('spiel-a')[0].nick, 'Alex'); assert.equal(stats.leaderboard('spiel-b').length, 0);
});

test('sendet begrenzte Lobby-Zustände, lehnt im Sperrmodus ab und schützt fremde Popups vor einem Partiestart', () => {
  const { context, users, lobby } = setup(), sent = [], started = [], session = { sendEvent: (type, data) => sent.push({ type, data }) };
  const settings = { ...config('spiel-a'), onStarted: entry => started.push(entry) }, open = lobby(settings);
  open.onEventReceived(users[1], 'hog:lobby:spiel-a:list', {}, lobbySession(context, users[1], 'spiel-a', session));
  open.onEventReceived(users[1], 'hog:lobby:spiel-a:create', {}, lobbySession(context, users[1], 'spiel-a', session));
  assert.ok(sent.length >= 2 && sent.every(event => JSON.stringify(event.data).length <= 9000));
  assert.equal(sent.at(-1).data.games.length, 1);
  const foreign = context.HOG.core.viewSessions.open(users[2], { owner: 'panel:anderes', mode: context.AppViewMode.Popup, create: () => context.AppContent.popupContent({ path: 'hilfe.html' }, 700, 600) });
  assert.match(open.joinFromLink(users[2], 'spiel-a-1').error, /schließe zuerst/);
  assert.equal(started.length, 0); assert.equal(users[2].getAppContentSession(context.AppViewMode.Popup), foreign);
  const blocked = [], drained = lobby(config('spiel-b'), { isDraining: () => true });
  drained.onEventReceived(users[3], 'hog:lobby:spiel-b:create', {}, lobbySession(context, users[3], 'spiel-b', { sendEvent: (type, data) => blocked.push(data) }));
  assert.match(blocked.at(-1).message, /Neue Partien sind gerade gesperrt/); assert.equal(drained.getOpenGames(users[3]).length, 0);
});
