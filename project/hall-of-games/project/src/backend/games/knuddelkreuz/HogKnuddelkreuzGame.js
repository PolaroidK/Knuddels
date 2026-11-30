// Baut Knuddelkreuz aus Regeln, Matchzustand, Projektion, KI und Spieltransport.
require('server/games/knuddelkreuz/ui/HogKnuddelkreuzGuide.js');
require('server/games/knuddelkreuz/domain/KnuddelkreuzRules.js');
require('server/games/knuddelkreuz/domain/KnuddelkreuzParticipants.js');
require('server/games/knuddelkreuz/domain/KnuddelkreuzSnapshot.js');
require('server/games/knuddelkreuz/domain/KnuddelkreuzMatch.js');
require('server/games/knuddelkreuz/domain/KnuddelkreuzComputer.js');
require('server/games/knuddelkreuz/ui/HogKnuddelkreuzOverlay.js');
require('server/games/knuddelkreuz/ui/HogKnuddelkreuzEvents.js');
require('server/games/knuddelkreuz/ui/HogKnuddelkreuzLobby.js');

HOG.games.knuddelkreuz = { create: function (shared) {
  var rules = HOG.game.createKnuddelkreuzRules(), match = HOG.game.createKnuddelkreuzMatch(rules), snapshot = HOG.game.createKnuddelkreuzSnapshot(rules), overlay = HOG.ui.createKnuddelkreuzOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnuddelkreuzEvents(match, snapshot, HOG.game.createKnuddelkreuzComputer(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddelkreuz' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelkreuzLobby(shared.lobbyFactory, events);
  return { id: 'knuddelkreuz', catalog: { id: 'knuddelkreuz', title: 'Knuddelkreuz', subtitle: '2–4 Spieler oder Computer', description: 'Würfle klug, kreuze Reihen und sammle Punkte.', icon: 'game-fallback', image: 'assets/game-art/knuddelkreuz-card.png' }, eventPrefixes: ['hog:lobby:knuddelkreuz:', 'hog:cross:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuddelkreuz:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: function () { events.drain(); lobby.drain(); }, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
