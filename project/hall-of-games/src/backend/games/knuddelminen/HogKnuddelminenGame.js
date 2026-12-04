// Baut Knuddelminen aus Regelwerk, Duell-Lobby und Spieltransport.
require('server/games/knuddelminen/ui/HogKnuddelminenGuide.js');
require('server/games/knuddelminen/domain/KnuddelminenBoard.js');
require('server/games/knuddelminen/domain/KnuddelminenMatch.js');
require('server/games/knuddelminen/ui/HogKnuddelminenOverlay.js');
require('server/games/knuddelminen/ui/HogKnuddelminenEvents.js');
require('server/games/knuddelminen/ui/HogKnuddelminenLobby.js');

HOG.games.knuddelminen = { create: function (shared) {
  var overlay = HOG.ui.createKnuddelminenOverlay(shared.settings), board = HOG.game.createKnuddelminenBoard(), match = HOG.game.createKnuddelminenMatch(board), lobby, events;
  events = HOG.ui.createKnuddelminenEvents(match, { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddelminen' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelminenLobby(shared.lobbyFactory, events);
  return { id: 'knuddelminen', catalog: { id: 'knuddelminen', title: 'Knuddelminen', subtitle: 'Allein oder im Duell', description: 'Räume allein gegen die Zeit oder im Duell um die meisten sicheren Felder.', icon: 'game-fallback', image: 'assets/game-art/knuddelminen-card-v1.png' }, eventPrefixes: ['hog:lobby:knuddelminen:', 'hog:knuddelminen:', 'hog:close-knuddelminen'], onEventReceived: function (user, type, data, session) { if (type === 'hog:close-knuddelminen') { events.onUserLeft(user); overlay.close(user); } else if (type.indexOf('hog:lobby:knuddelminen:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
