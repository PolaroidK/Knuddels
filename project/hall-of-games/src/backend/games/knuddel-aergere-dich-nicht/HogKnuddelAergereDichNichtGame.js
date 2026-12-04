// Verdrahtet Regeln, Computer, Lobby und Popup des Spiels.
require('server/games/knuddel-aergere-dich-nicht/ui/HogKnuddelAergereDichNichtGuide.js');
require('server/games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtBoard.js');
require('server/games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtPlacements.js');
require('server/games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtEventLog.js');
require('server/games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtSnapshot.js');
require('server/games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtMatchIndex.js');
require('server/games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtMatch.js');
require('server/games/knuddel-aergere-dich-nicht/domain/KnuddelAergereDichNichtComputer.js');
require('server/games/knuddel-aergere-dich-nicht/ui/HogKnuddelAergereDichNichtOverlay.js');
require('server/games/knuddel-aergere-dich-nicht/ui/HogKnuddelAergereDichNichtEvents.js');
require('server/games/knuddel-aergere-dich-nicht/ui/HogKnuddelAergereDichNichtLobby.js');
HOG.games.knuddelAergereDichNicht = { create: function (shared) {
  var overlay = HOG.ui.createKnuddelAergereDichNichtOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnuddelAergereDichNichtEvents(HOG.game.createKnuddelAergereDichNichtMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddel ärgere dich nicht' }, game); } }, onFinished: function (game) { lobby.releasePlayers(game.players.map(function (entry) { return entry.id; })); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelAergereDichNichtLobby(shared.lobbyFactory, events);
  return { id: 'knuddel-aergere-dich-nicht', catalog: { id: 'knuddel-aergere-dich-nicht', title: 'Knuddel ärgere dich nicht', subtitle: '2–4 Spielende oder Computer', description: 'Würfle, schlage und bringe vier Knuddel sicher ins Ziel.', icon: 'game-fallback', image: 'assets/game-art/knuddel-aergere-dich-nicht-card.png' }, eventPrefixes: ['hog:lobby:knuddel-aergere-dich-nicht:', 'hog:aergere:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuddel-aergere-dich-nicht:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
