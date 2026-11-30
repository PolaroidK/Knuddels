// Baut Knuno aus Regeln, Transport und Lobby zusammen.
require('server/games/knuno/ui/HogKnunoGuide.js');
require('server/games/knuno/domain/KnunoMatch.js');
require('server/games/knuno/domain/KnunoComputer.js');
require('server/games/knuno/ui/HogKnunoOverlay.js');
require('server/games/knuno/ui/HogKnunoEvents.js');
require('server/games/knuno/ui/HogKnunoLobby.js');

HOG.games.knuno = { create: function (shared) {
  var overlay = HOG.ui.createKnunoOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnunoEvents(HOG.game.createKnunoMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuno' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnunoLobby(shared.lobbyFactory, events);
  return { id: 'knuno', catalog: { id: 'knuno', title: 'Knuno', subtitle: 'Kartenduell oder Computer', description: 'Lege passende Karten ab, rufe Knuddel und gewinne die Runde.', icon: 'game-knuno', image: 'assets/game-art/knuno-card.jpg' }, eventPrefixes: ['hog:lobby:knuno:', 'hog:knuno:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuno:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
