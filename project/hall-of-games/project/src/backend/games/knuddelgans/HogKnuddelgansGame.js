// Verdrahtet ausschließlich die fachlich getrennten Knuddelgans-Bausteine.
require('server/games/knuddelgans/domain/KnuddelgansRules.js');
require('server/games/knuddelgans/domain/KnuddelgansSnapshot.js');
require('server/games/knuddelgans/domain/KnuddelgansTurns.js');
require('server/games/knuddelgans/domain/KnuddelgansMoves.js');
require('server/games/knuddelgans/domain/KnuddelgansMatch.js');
require('server/games/knuddelgans/domain/KnuddelgansComputer.js');
require('server/games/knuddelgans/ui/HogKnuddelgansGuide.js');
require('server/games/knuddelgans/ui/HogKnuddelgansOverlay.js');
require('server/games/knuddelgans/ui/HogKnuddelgansEvents.js');
require('server/games/knuddelgans/ui/HogKnuddelgansLobby.js');
HOG.games.knuddelgans = { create: function (shared) {
  var rules = HOG.game.createKnuddelgansRules(), overlay = HOG.ui.createKnuddelgansOverlay(shared.settings), lobby, events, match = HOG.game.createKnuddelgansMatch(rules);
  events = HOG.ui.createKnuddelgansEvents(match, { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ id: 'knuddelgans', title: 'Knuddelgans' }, game); } }, onFinished: function (game, players) { HOG.core.finishLobbyGame({ recordResult: lobby.recordResult, releasePlayers: function () { lobby.releasePlayers(players); } }, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelgansLobby(shared.lobbyFactory, events);
  return { id: 'knuddelgans', catalog: { id: 'knuddelgans', title: 'Knuddelgans', subtitle: '2–4 Spielende oder Computer', description: 'Würfle über Gänsefelder und meistere die besonderen Orte.', icon: 'knuddelgans', image: 'assets/game-art/knuddelgans.png' }, eventPrefixes: ['hog:lobby:knuddelgans:', 'hog:gans:'], onEventReceived: function (user, type, data, session) { return type.indexOf('hog:lobby:knuddelgans:') === 0 ? lobby.onEventReceived(user, type, data, session) : events.onEventReceived(user, type, data, session); }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
