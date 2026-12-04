// Verdrahtet ausschließlich die fachlich getrennten Schachmodule.
require('server/games/schach/ui/HogSchachGuide.js');
require('server/games/schach/shared/ChessBoard.js');
require('server/games/schach/shared/ChessMoves.js');
require('server/games/schach/shared/ChessExecution.js');
require('server/games/schach/shared/ChessStatus.js');
require('server/games/schach/shared/ChessNotation.js');
require('server/games/schach/domain/ChessClock.js');
require('server/games/schach/domain/ChessMatch.js');
require('server/games/schach/domain/ChessComputer.js');
require('server/games/schach/ui/HogSchachOverlay.js');
require('server/games/schach/ui/HogSchachEvents.js');
require('server/games/schach/ui/HogSchachLobby.js');
HOG.games.schach = { create: function (shared) { var overlay = HOG.ui.createSchachOverlay(shared.settings), clock = HOG.game.createChessClock(), lobby, events, match = HOG.game.createChessMatch(clock), computer = HOG.game.createChessComputer(); events = HOG.ui.createSchachEvents(match, computer, { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Schach' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } }); lobby = HOG.ui.createSchachLobby(shared.lobbyFactory, events); return { id: 'schach', catalog: { id: 'schach', title: 'Schach', subtitle: '1 gegen 1 oder Computer', description: 'Setze den gegnerischen König schachmatt.', icon: 'game-fallback', image: 'assets/game-art/schach-catalog-card-v1.png' }, eventPrefixes: ['hog:lobby:schach:', 'hog:chess:'], onEventReceived: function (user, type, data, session) { return type.indexOf('hog:lobby:schach:') === 0 ? lobby.onEventReceived(user, type, data, session) : events.onEventReceived(user, type, data, session); }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: events.drain, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby }; } };
