// Verdrahtet die fachlich getrennten Knuddelleiter-Bausteine.
require('server/games/knuddelleiter/ui/HogKnuddelleiterGuide.js');
require('server/games/knuddelleiter/domain/KnuddelleiterBoard.js');
require('server/games/knuddelleiter/domain/KnuddelleiterSnapshot.js');
require('server/games/knuddelleiter/domain/KnuddelleiterMatch.js');
require('server/games/knuddelleiter/domain/KnuddelleiterComputer.js');
require('server/games/knuddelleiter/ui/HogKnuddelleiterOverlay.js');
require('server/games/knuddelleiter/ui/HogKnuddelleiterEvents.js');
require('server/games/knuddelleiter/ui/HogKnuddelleiterLobby.js');
HOG.games.knuddelleiter = { create: function (shared) {
  var board = HOG.game.createKnuddelleiterBoard(), overlay = HOG.ui.createKnuddelleiterOverlay(shared.settings), lobby, events, match = HOG.game.createKnuddelleiterMatch(board);
  events = HOG.ui.createKnuddelleiterEvents(match, { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddelleiter' }, game); } }, onFinished: function (game, players) { HOG.core.finishLobbyGame({ recordResult: lobby.recordResult, releasePlayers: function () { lobby.releasePlayers(players); } }, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelleiterLobby(shared.lobbyFactory, events);
  return { id: 'knuddelleiter', catalog: { id: 'knuddelleiter', title: 'Knuddelleiter', subtitle: '2–4 Spielende oder Computer', description: 'Klettere über Leitern zum Ziel und meide die Rutschwege.', icon: 'knuddelleiter', image: 'assets/game-art/knuddelleiter-catalog-card-v1.png' }, eventPrefixes: ['hog:lobby:knuddelleiter:', 'hog:leiter:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuddelleiter:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
