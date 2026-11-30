// Verdrahtet Regeln, Lobby, Ansicht und Transport von Knuddelpfade.
require('server/games/knuddelpfade/ui/HogKnuddelpfadeGuide.js');
require('server/games/knuddelpfade/domain/KnuddelpfadeTiles.js');
require('server/games/knuddelpfade/domain/KnuddelpfadeMatch.js');
require('server/games/knuddelpfade/domain/KnuddelpfadeComputer.js');
require('server/games/knuddelpfade/ui/HogKnuddelpfadeOverlay.js');
require('server/games/knuddelpfade/ui/HogKnuddelpfadeEvents.js');
require('server/games/knuddelpfade/ui/HogKnuddelpfadeLobby.js');
HOG.games.knuddelpfade = { create: function (shared) {
  var tiles = HOG.game.createKnuddelpfadeTiles(), match = HOG.game.createKnuddelpfadeMatch(tiles, HOG.core.random), overlay = HOG.ui.createKnuddelpfadeOverlay(shared.settings), lobby, events;
  events = HOG.ui.createKnuddelpfadeEvents(match, HOG.game.createKnuddelpfadeComputer(tiles, HOG.core.random), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddelpfade' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
  lobby = HOG.ui.createKnuddelpfadeLobby(shared.lobbyFactory, events);
  return { id: 'knuddelpfade', catalog: { id: 'knuddelpfade', title: 'Knuddelpfade', subtitle: '2–4 Spielende oder Computer', description: 'Drehe Wegkacheln, folge dem Pfad und bleibe als Letztes auf dem Brett.', icon: 'game-fallback', image: HOG.core.assetUrl('games/knuddelpfade/assets/knuddelpfade-catalog-card-v1.png') }, eventPrefixes: ['hog:lobby:knuddelpfade:', 'hog:paths:'], onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuddelpfade:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } }, onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount, drain: events.drain, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby };
} };
