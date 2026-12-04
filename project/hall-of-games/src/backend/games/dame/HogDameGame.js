// Verdrahtet das eigenständige Knuddel-Dame-Paket mit Katalog und Lobby.
require('server/games/dame/domain/DameBoard.js');
require('server/games/dame/domain/DameSnapshot.js');
require('server/games/dame/domain/DameMatch.js');
require('server/games/dame/domain/DameComputer.js');
require('server/games/dame/ui/HogDameGuide.js');
require('server/games/dame/ui/HogDameOverlay.js');
require('server/games/dame/ui/HogDameEvents.js');
require('server/games/dame/ui/HogDameLobby.js');
HOG.games.dame = { create: function (shared) {
  var board = HOG.game.createDameBoard(), match = HOG.game.createDameMatch(board), overlay = HOG.ui.createDameOverlay(shared.settings), lobby, events;
  events = HOG.ui.createDameEvents(match, HOG.game.createDameComputer(board), { openGame: overlay.openGame, openForUser: overlay.openForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddel-Dame' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } }); lobby = HOG.ui.createDameLobby(shared.lobbyFactory, events);
  return { id: 'dame', catalog: { id: 'dame', title: 'Knuddel-Dame', subtitle: '1 gegen 1 oder Computer', description: 'Ziehe diagonal, schlage verpflichtend und kröne deine Steine.', icon: 'game-fallback', image: 'assets/game-art/dame-card.png' }, eventPrefixes: ['hog:lobby:dame:', 'hog:dame:'], open: lobby.open, onEventReceived: function (user, type, data, session) { return type.indexOf('hog:lobby:dame:') === 0 ? lobby.onEventReceived(user, type, data, session) : events.onEventReceived(user, type, data, session); }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
