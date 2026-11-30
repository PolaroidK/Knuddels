// Verdrahtet ausschließlich die getrennten Knuddelrennen-Bausteine.
require('server/games/knuddelrennen/domain/KnuddelrennenRules.js');
require('server/games/knuddelrennen/domain/KnuddelrennenSnapshot.js');
require('server/games/knuddelrennen/domain/KnuddelrennenMatch.js');
require('server/games/knuddelrennen/domain/KnuddelrennenComputer.js');
require('server/games/knuddelrennen/ui/HogKnuddelrennenGuide.js');
require('server/games/knuddelrennen/ui/HogKnuddelrennenOverlay.js');
require('server/games/knuddelrennen/ui/HogKnuddelrennenEvents.js');
require('server/games/knuddelrennen/ui/HogKnuddelrennenLobby.js');
HOG.games.knuddelrennen = { create: function (shared) {
  var rules = HOG.game.createKnuddelrennenRules(), match = HOG.game.createKnuddelrennenMatch(rules), overlay = HOG.ui.createKnuddelrennenOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnuddelrennenEvents(match, rules, { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, closeGame: overlay.close, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ id: 'knuddelrennen', title: 'Knuddelrennen' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.releasePlayers([String(user.getUserId())]); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelrennenLobby(shared.lobbyFactory, events);
  return { id: 'knuddelrennen', catalog: { id: 'knuddelrennen', title: 'Knuddelrennen', subtitle: '2–4 Spielende oder Computer', description: 'Wähle eine Würfelbahn und führe deinen Knuddel als Erster durchs Ziel.', icon: 'knuddelrennen', image: 'assets/game-art/knuddelrennen.png' }, eventPrefixes: ['hog:lobby:knuddelrennen:', 'hog:rennen:'], onEventReceived: function (user, type, data, session) { return type.indexOf('hog:lobby:knuddelrennen:') === 0 ? lobby.onEventReceived(user, type, data, session) : events.onEventReceived(user, type, data, session); }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
