// Richtet die eigene Zwei- bis Vierpersonelobby ein.
HOG.ui.createKnuddelleiterLobby = function (factory, events) {
  var lobby = factory.create({
    gameId: 'knuddelleiter', soundEffects: true, title: 'Knuddelleiter', icon: 'knuddelleiter', image: 'assets/game-art/knuddelleiter-catalog-card-v1.png', subtitle: '2–4 Spielende oder Computer', roles: ['Knuddel 1', 'Knuddel 2', 'Knuddel 3', 'Knuddel 4'], minPlayers: 2, maxPlayers: 4,
    options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Modus', values: ['Spieler', 'Computer'], default: 'Computer' }, { id: 'playerCount', label: 'Spielerzahl', values: ['2', '3', '4'], default: '2' }, HOG.core.playerColours.option('standard', 'red')], { id: 'opponent', value: 'Computer' }),
    help: 'Würfle einmal pro Zug, ziehe bis zu Feld 100 und nutze die festen Leitern. Rutschwege bringen dich zurück; die 100 muss exakt erreicht werden. Bereits reservierte Knuddel-Farben bleiben gesperrt.',
    onCreate: function (user, data, session) { if (!data.options || data.options.opponent !== 'Computer') { return false; } events.startComputer(user, { timeout: data.timeout, playerCount: data.options.playerCount, colour: data.options.colour, level: data.options.level }, session); return true; },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return { open: function (user) { if (events.hasActiveGame(user)) { return events.restore(user); } if (events.releaseInactive(user)) { lobby.releasePlayers([String(user.getUserId())]); } return lobby.open(user); }, onEventReceived: lobby.onEventReceived, onUserLeft: lobby.onUserLeft, close: lobby.close, joinFromLink: lobby.joinFromLink, getOpenGames: lobby.getOpenGames, recordResult: lobby.recordResult, releasePlayers: lobby.releasePlayers, leaderboard: lobby.leaderboard, statsFor: lobby.statsFor, playedBy: lobby.playedBy, drain: lobby.drain, notifyShutdown: lobby.notifyShutdown };
};
