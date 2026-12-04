// Verdrahtet das eigenständige Mau-Mau-Spielpaket.
require('server/games/mau-mau/ui/HogMauMauGuide.js');
require('server/games/mau-mau/domain/MauMauDeck.js');
require('server/games/mau-mau/domain/MauMauRules.js');
require('server/games/mau-mau/domain/MauMauGameLifecycle.js');
require('server/games/mau-mau/domain/MauMauMatch.js');
require('server/games/mau-mau/domain/MauMauComputer.js');
require('server/games/mau-mau/ui/HogMauMauOverlay.js');
require('server/games/mau-mau/ui/HogMauMauEvents.js');
require('server/games/mau-mau/ui/HogMauMauLobby.js');

HOG.games.mauMau = { create: function (shared) {
  var overlay = HOG.ui.createMauMauOverlay(shared.settings), lobby, events;
  events = HOG.ui.createMauMauEvents(HOG.game.createMauMauMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Mau-Mau' }, game); } }, onFinished: function (game, remainingPlayers) { lobby.releasePlayers(remainingPlayers); }, reopenLobby: function (user) { overlay.close(user); lobby.releasePlayers([String(user.getUserId())]); lobby.open(user); } });
  lobby = HOG.ui.createMauMauLobby(shared.lobbyFactory, events);
  return { id: 'mau-mau', catalog: { id: 'mau-mau', title: 'Mau-Mau', subtitle: '2–4 Spielende oder Computer', description: 'Lege passende Karten ab, rufe Mau und werde deine Hand los.', icon: 'game-fallback', image: 'assets/game-art/mau-mau-catalog-card-v1.png' }, eventPrefixes: ['hog:lobby:mau-mau:', 'hog:mau-mau:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:mau-mau:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
