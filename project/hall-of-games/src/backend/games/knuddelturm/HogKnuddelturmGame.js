// Baut das eigenständige Knuddelturm-Paket aus Regeln, Ereignissen und eigener Lobby.
require('server/games/knuddelturm/ui/HogKnuddelturmGuide.js');
require('server/games/knuddelturm/domain/TowerGeometry.js');
require('server/games/knuddelturm/domain/TowerPhysics.js');
require('server/games/knuddelturm/domain/KnuddelturmMatch.js');
require('server/games/knuddelturm/domain/TowerComputer.js');
require('server/games/knuddelturm/ui/HogKnuddelturmOverlay.js');
require('server/games/knuddelturm/ui/HogKnuddelturmEvents.js');
require('server/games/knuddelturm/ui/HogKnuddelturmLobby.js');

HOG.games.knuddelturm = { create: function (shared) {
  var overlay = HOG.ui.createKnuddelturmOverlay(shared.settings), physics = HOG.game.createTowerPhysics(HOG.game.towerGeometry), match = HOG.game.createKnuddelturmMatch(HOG.game.towerGeometry, physics), lobby, events;
  events = HOG.ui.createKnuddelturmEvents(match, HOG.game.createTowerComputer(physics), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddelturm' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelturmLobby(shared.lobbyFactory, events);
  return { id: 'knuddelturm', catalog: { id: 'knuddelturm', hidden: false, title: 'Knuddelturm', subtitle: '1 gegen KI oder 2 Spieler · 3D-Turmduell', description: 'Zieh Holzklötze heraus, lege sie oben ab und halte den Turm stabil.', icon: 'knuddelturm', image: 'assets/game-art/knuddelturm-catalog-v2.png' }, eventPrefixes: ['hog:lobby:knuddelturm:', 'hog:tower:', 'hog:close-knuddelturm'], onEventReceived: function (user, type, data, session) { if (type === 'hog:close-knuddelturm') { events.onUserLeft(user); overlay.close(user); } else if (type.indexOf('hog:lobby:knuddelturm:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: lobby.drain, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
