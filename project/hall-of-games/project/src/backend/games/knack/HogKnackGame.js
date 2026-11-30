// Verdrahtet das eigenständige Knack-Spielpaket.
require('server/games/knack/ui/HogKnackGuide.js');
require('server/games/knack/domain/KnackScoring.js');
require('server/games/knack/domain/KnackDeck.js');
require('server/games/knack/domain/KnackSnapshot.js');
require('server/games/knack/domain/KnackMatch.js');
require('server/games/knack/domain/KnackComputer.js');
require('server/games/knack/ui/HogKnackOverlay.js');
require('server/games/knack/ui/HogKnackEvents.js');
require('server/games/knack/ui/HogKnackLobby.js');

HOG.games.knack = { create: function (shared) {
  var overlay = HOG.ui.createKnackOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnackEvents(HOG.game.createKnackMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knack' }, game); } }, onFinished: function (game, remainingPlayers) { lobby.releasePlayers(remainingPlayers); }, reopenLobby: function (user) { overlay.close(user); lobby.releasePlayers([String(user.getUserId())]); lobby.open(user); } });
  lobby = HOG.ui.createKnackLobby(shared.lobbyFactory, events);
  return { id: 'knack', catalog: { id: 'knack', title: 'Knack', subtitle: '2–4 Spielende oder Computer', description: 'Tausche Karten, klopfe im richtigen Moment und überlebe mit deinen Knuddeln.', icon: 'game-fallback', image: 'assets/game-art/knack-card.jpg' }, eventPrefixes: ['hog:lobby:knack:', 'hog:knack:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knack:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
