// Baut das Mehrspieler-Paket Knuffeln aus Regeln, Lobby und Eventtransport.
require('server/games/knuffeln/ui/HogKnuffelnGuide.js');
require('server/games/knuffeln/domain/KnuffelnRules.js');
require('server/games/knuffeln/domain/KnuffelnMatch.js');
require('server/games/knuffeln/domain/KnuffelnComputer.js');
require('server/games/knuffeln/ui/HogKnuffelnOverlay.js');
require('server/games/knuffeln/ui/HogKnuffelnEvents.js');
require('server/games/knuffeln/ui/HogKnuffelnLobby.js');

HOG.games.knuffeln = { create: function (shared) {
  var overlay = HOG.ui.createKnuffelnOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnuffelnEvents(HOG.game.createKnuffelnMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuffeln' }, game); } }, onFinished: function (game) { lobby.releasePlayers(game.players.map(function (entry) { return entry.id; })); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuffelnLobby(shared.lobbyFactory, events);
  return { id: 'knuffeln', catalog: { id: 'knuffeln', title: 'Knuffeln', subtitle: '2–4 Spieler oder Computer', description: 'Würfle starke Kombinationen und fülle deinen Wertungsblock.', icon: 'game-fallback', image: 'assets/game-art/knuffeln-card.jpg' }, eventPrefixes: ['hog:lobby:knuffeln:', 'hog:knuffeln:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuffeln:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
