// Baut das Knuddelmory-Spielpaket aus der gemeinsamen HOG-Infrastruktur.
require('server/games/knuddelmory/ui/HogKnuddelmoryGuide.js');
require('server/games/knuddelmory/domain/KnuddelmoryMotifs.js');
require('server/games/knuddelmory/domain/KnuddelmoryMatch.js');
require('server/games/knuddelmory/domain/KnuddelmoryComputerMemory.js');
require('server/games/knuddelmory/ui/HogKnuddelmoryOverlay.js');
require('server/games/knuddelmory/ui/HogKnuddelmoryEvents.js');
require('server/games/knuddelmory/ui/HogKnuddelmoryLobby.js');

HOG.games.knuddelmory = { create: function (shared) {
  var overlay = HOG.ui.createKnuddelmoryOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnuddelmoryEvents(HOG.game.createKnuddelmoryMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddelpärchen' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, onSoloFinished: function (game) { if (!shared.testMode || !shared.testMode.excludes || !shared.testMode.excludes(game)) { shared.soloStats.record('knuddelmory', game.players[0].id, game.result.moves, game.result.seconds); } }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelmoryLobby(shared.lobbyFactory, events);
  return { id: 'knuddelmory', catalog: { id: 'knuddelmory', title: 'Knuddelpärchen', subtitle: '1 gegen 1', description: 'Finde Paare und knuddel dich zum Sieg.', icon: 'knuddelmory', image: 'assets/game-art/knuddelmory-card.jpg' }, eventPrefixes: ['hog:lobby:knuddelmory:', 'hog:memory:', 'hog:close-knuddelmory'], onEventReceived: function (user, type, data, session) { if (type === 'hog:close-knuddelmory') { events.onUserLeft(user); overlay.close(user); } else if (type.indexOf('hog:lobby:knuddelmory:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: lobby.drain, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
