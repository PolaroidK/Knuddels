// Baut das vollständige 4-Knuddel-Spielpaket aus gemeinsam bereitgestellten HOG-Diensten.
require('server/games/four-knuddel/ui/HogFourKnuddelGuide.js');
require('server/games/four-knuddel/domain/FourKnuddelComputer.js');
require('server/games/four-knuddel/domain/FourKnuddelMatch.js');
require('server/games/four-knuddel/ui/HogFourKnuddelOverlay.js');
require('server/games/four-knuddel/ui/HogFourKnuddelEvents.js');
require('server/games/four-knuddel/ui/HogFourKnuddelLobby.js');

HOG.games.fourKnuddel = {
  create: function (shared) {
    var overlay = HOG.ui.createFourKnuddelOverlay(shared.settings), lobby, events;
    events = HOG.ui.createFourKnuddelEvents(HOG.game.createFourKnuddelMatch(), {
      openGame: overlay.openGame, openGameForUser: overlay.openGameForUser,
      onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: '4-Knuddel-Gewinnt' }, game); } },
      onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); },
      reopenLobby: function (user) { overlay.close(user); lobby.open(user); }
    });
    lobby = HOG.ui.createFourKnuddelLobby(shared.lobbyFactory, events);
    return {
      id: 'four-knuddel', catalog: { id: 'four-knuddel', title: '4-Knuddel-Gewinnt', catalogTitle: '4 Knuddel', subtitle: '1 gegen 1', description: 'Setze vier Knuddel in eine Reihe.', icon: 'four-knuddel', image: 'assets/game-art/four-knuddel-card.jpg' },
      eventPrefixes: ['hog:lobby:four-knuddel:', 'hog:four:'],
      onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:four-knuddel:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } },
      onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); }, activeGameCount: events.activeGameCount,
      drain: lobby.drain, notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); }, lobby: lobby
    };
  }
};
