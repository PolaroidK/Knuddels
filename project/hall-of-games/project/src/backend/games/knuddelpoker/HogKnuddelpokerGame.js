// Verdrahtet das eigenständige Knuddelpoker-Spielpaket.
require('server/games/knuddelpoker/ui/HogKnuddelpokerGuide.js');
require('server/games/knuddelpoker/domain/KnuddelpokerRules.js');
require('server/games/knuddelpoker/domain/KnuddelpokerMatch.js');
require('server/games/knuddelpoker/domain/KnuddelpokerComputer.js');
require('server/games/knuddelpoker/ui/HogKnuddelpokerOverlay.js');
require('server/games/knuddelpoker/ui/HogKnuddelpokerEvents.js');
require('server/games/knuddelpoker/ui/HogKnuddelpokerLobby.js');

HOG.games.knuddelpoker = { create: function (shared) {
  var overlay = HOG.ui.createKnuddelpokerOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnuddelpokerEvents(HOG.game.createKnuddelpokerMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ id: 'knuddelpoker', title: 'Knuddelpoker' }, game); } }, onFinished: function (game, remainingPlayers) { lobby.releasePlayers(remainingPlayers); }, reopenLobby: function (user) { overlay.close(user); lobby.releasePlayers([String(user.getUserId())]); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelpokerLobby(shared.lobbyFactory, events);
  return { id: 'knuddelpoker', catalog: { id: 'knuddelpoker', title: 'Knuddelpoker', subtitle: '2–4 Spielende oder Computer', description: 'Sichere starke Pokerhände und gewinne sieben Würfelrunden.', icon: 'game-fallback', image: 'assets/game-art/knuddelpoker-catalog-card-v1.png' }, eventPrefixes: ['hog:lobby:knuddelpoker:', 'hog:knuddelpoker:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuddelpoker:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
