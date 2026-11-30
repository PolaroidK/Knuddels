// Verdrahtet das eigenständige Knuddelzehn-Spielpaket.
require('server/games/knuddelzehn/ui/HogKnuddelzehnGuide.js');
require('server/games/knuddelzehn/domain/KnuddelzehnRules.js');
require('server/games/knuddelzehn/domain/KnuddelzehnSnapshot.js');
require('server/games/knuddelzehn/domain/KnuddelzehnMatch.js');
require('server/games/knuddelzehn/domain/KnuddelzehnComputer.js');
require('server/games/knuddelzehn/ui/HogKnuddelzehnOverlay.js');
require('server/games/knuddelzehn/ui/HogKnuddelzehnEvents.js');
require('server/games/knuddelzehn/ui/HogKnuddelzehnLobby.js');

HOG.games.knuddelzehn = { create: function (shared) {
  var overlay = HOG.ui.createKnuddelzehnOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnuddelzehnEvents(HOG.game.createKnuddelzehnMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ id: 'knuddelzehn', title: 'Knuddelzehn' }, game); } }, onFinished: function (game, remainingPlayers) { lobby.releasePlayers(remainingPlayers); }, reopenLobby: function (user) { overlay.close(user); lobby.releasePlayers([String(user.getUserId())]); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelzehnLobby(shared.lobbyFactory, events);
  return { id: 'knuddelzehn', catalog: { id: 'knuddelzehn', title: 'Knuddelzehn', subtitle: '2–4 Spielende oder Computer', description: 'Riskiere Würfelpunkte, sichere den Topf und erreiche 10.000.', icon: 'game-fallback', image: 'assets/game-art/knuddelzehn-catalog-card-v1.png' }, eventPrefixes: ['hog:lobby:knuddelzehn:', 'hog:knuddelzehn:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuddelzehn:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
