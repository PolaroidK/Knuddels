// Konfiguriert die Halma-Lobby mit verbindlicher eigener Farbwahl.
HOG.ui.createHalmaLobby = function (factory, events) {
  var lobby = factory.create({
    gameId: 'halma', soundEffects: true, title: 'Knuddel-Halma', icon: 'game-fallback', image: 'assets/game-art/halma-card-v1.png', subtitle: '2–6 Spielende oder Computer', roles: ['Stern 1', 'Stern 2', 'Stern 3', 'Stern 4', 'Stern 5', 'Stern 6'], minPlayers: 2, maxPlayers: 6,
    options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Modus', values: ['Spieler', 'Computer'], default: 'Computer' }, { id: 'playerCount', label: 'Spielerzahl', values: ['2', '3', '4', '6'], default: '2' }, HOG.core.playerColours.option('halma', 'red')], { id: 'opponent', value: 'Computer' }),
    help: 'Ziehe einen Knuddel auf ein Nachbarfeld oder springe über belegte Felder. Mehrfachsprünge sind erlaubt, geschlagen wird nie. Wer alle zehn Knuddel im gegenüberliegenden Stern unterbringt, gewinnt.',
    onCreate: function (user, data, session) { if (!data.options || data.options.opponent !== 'Computer') { return false; } events.startComputer(user, { playerCount: data.options.playerCount, colour: data.options.colour, level: data.options.level, timeout: data.timeout }, session); return true; }, onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
