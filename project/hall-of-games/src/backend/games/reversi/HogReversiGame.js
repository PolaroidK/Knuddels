// Baut das eigenständige Solo-Spiel Knuddelversi aus klar getrennten Modulen.
require('server/games/reversi/ui/HogReversiGuide.js');
require('server/games/reversi/domain/ReversiBoard.js');
require('server/games/reversi/domain/ReversiColours.js');
require('server/games/reversi/domain/ReversiComputer.js');
require('server/games/reversi/domain/ReversiMatch.js');
require('server/games/reversi/ui/HogReversiOverlay.js');
require('server/games/reversi/ui/HogReversiEvents.js');
require('server/games/reversi/ui/HogReversiLobby.js');

HOG.games.reversi = { create: function (shared) {
  var boardRules = HOG.game.createReversiBoard(), colours = HOG.game.createReversiColours(), match = HOG.game.createReversiMatch(boardRules, HOG.game.createReversiComputer(boardRules), colours), overlay = HOG.ui.createReversiOverlay(shared.settings), lobby, events;
  events = HOG.ui.createReversiEvents(match, { openGame: overlay.openGame, openForUser: overlay.openForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddelversi' }, game); } }, onFinishedExit: function (user) { overlay.close(user); lobby.open(user); } }); lobby = HOG.ui.createReversiLobby(shared.lobbyFactory, events);
  return { id: 'reversi', catalog: { id: 'reversi', title: 'Knuddelversi', subtitle: 'Solo gegen Computer', description: 'Erobere das Brett mit deiner Knuddel-Farbe.', icon: 'game-fallback', image: 'assets/game-art/knuddelversi-card.png' }, eventPrefixes: ['hog:lobby:reversi:', 'hog:reversi:', 'hog:close-reversi'], open: lobby.open, onEventReceived: function (user, type, data, session) { if (type === 'hog:close-reversi') { events.onUserLeft(user); overlay.close(user); } else if (type.indexOf('hog:lobby:reversi:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: lobby.drain, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
