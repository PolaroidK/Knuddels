// Verdrahtet das isolierte Halma-Spielpaket mit dem HOG-Spielekatalog.
require('server/games/halma/domain/HalmaGeometry.js');
require('server/games/halma/domain/HalmaMoves.js');
require('server/games/halma/domain/HalmaGoalDistance.js');
require('server/games/halma/domain/HalmaComputer.js');
require('server/games/halma/domain/HalmaSnapshot.js');
require('server/games/halma/domain/HalmaMatch.js');
require('server/games/halma/ui/HogHalmaOverlay.js');
require('server/games/halma/ui/HogHalmaEvents.js');
require('server/games/halma/ui/HogHalmaLobby.js');
require('server/games/halma/ui/HalmaGuide.js');
HOG.games.halma = { create: function (shared) {
  var geometry = HOG.game.createHalmaGeometry(), moves = HOG.game.createHalmaMoves(geometry), match = HOG.game.createHalmaMatch(geometry, moves, HOG.game.createHalmaComputer(geometry, moves)), overlay = HOG.ui.createHalmaOverlay(shared.settings), lobby, events;
  events = HOG.ui.createHalmaEvents(match, { openGame: overlay.openGame, openForUser: overlay.openForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddel-Halma' }, game); } }, onFinished: function (game) { lobby.releasePlayers(game.players.map(function (entry) { return entry.id; })); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } }); lobby = HOG.ui.createHalmaLobby(shared.lobbyFactory, events);
  return { id: 'halma', catalog: { id: 'halma', title: 'Knuddel-Halma', subtitle: '2–6 Spielende oder Computer', description: 'Springe über Knuddel in den gegenüberliegenden Stern.', icon: 'game-fallback', image: 'assets/game-art/halma-card-v1.png' }, eventPrefixes: ['hog:lobby:halma:', 'hog:halma:'], open: lobby.open, onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:halma:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
