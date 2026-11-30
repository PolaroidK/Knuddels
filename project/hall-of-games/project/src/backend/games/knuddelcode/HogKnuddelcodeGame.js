// Baut das Knuddelcode-Paket aus Regeln, Einzelspiel-UI und Eventtransport.
require('server/games/knuddelcode/ui/HogKnuddelcodeGuide.js');
require('server/games/knuddelcode/domain/KnuddelcodeRules.js');
require('server/games/knuddelcode/domain/KnuddelcodeComputer.js');
require('server/games/knuddelcode/domain/KnuddelcodeSnapshot.js');
require('server/games/knuddelcode/domain/KnuddelcodeMatch.js');
require('server/games/knuddelcode/ui/HogKnuddelcodeOverlay.js');
require('server/games/knuddelcode/ui/HogKnuddelcodeEvents.js');
require('server/games/knuddelcode/ui/HogKnuddelcodeLobby.js');

HOG.games.knuddelcode = {
  create: function (shared) {
    var overlay = HOG.ui.createKnuddelcodeOverlay(shared.settings), lobby, events;
    events = HOG.ui.createKnuddelcodeEvents(HOG.game.createKnuddelcodeMatch(), { openGame: overlay.openGame, openGameForUser: overlay.openGameForUser, onGameFinished: function (game) { if (shared.results) { shared.results.announce({ title: 'Knuddelcode' }, game); } }, onFinished: function (game) { HOG.core.finishLobbyGame(lobby, game); }, reopenLobby: function (user) { overlay.close(user); lobby.open(user); } });
    lobby = HOG.ui.createKnuddelcodeLobby(shared.lobbyFactory, events);
    return {
      id: 'knuddelcode',
      catalog: { id: 'knuddelcode', title: 'Knuddelcode', subtitle: '1 gegen 1 oder Computer', description: 'Entschlüssle einen Geheimcode aus Knuddeln.', icon: 'game-fallback', image: 'assets/game-art/knuddelcode-card.jpg' },
      eventPrefixes: ['hog:lobby:knuddelcode:', 'hog:code:'],
      onEventReceived: function (user, type, data, session) { if (type.indexOf('hog:lobby:knuddelcode:') === 0) { lobby.onEventReceived(user, type, data, session); } else { events.onEventReceived(user, type, data, session); } },
      onUserLeft: function (user) { events.onUserLeft(user); lobby.onUserLeft(user); },
      activeGameCount: events.activeGameCount,
      drain: events.drain,
      notifyShutdown: function () { lobby.notifyShutdown(); events.notifyShutdown(); },
      lobby: lobby
    };
  }
};
