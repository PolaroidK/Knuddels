// Konfiguriert die eigene HOG-Lobby von 4-Knuddel-Gewinnt.
HOG.ui.createFourKnuddelLobby = function (factory, events) {
  var lobby = factory.create({
    gameId: 'four-knuddel', soundEffects: true, title: '4-Knuddel-Gewinnt', icon: 'four-knuddel', image: 'assets/game-art/four-knuddel-catalog.jpg', subtitle: '1 gegen 1',
    roles: ['Knuddel 1', 'Knuddel 2'], playerChoice: true, options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Gegner', values: ['Spieler', 'Computer'], default: 'Computer' }, HOG.core.playerColours.option('standard', 'red')], { id: 'opponent', value: 'Computer' }, { label: 'Schwierigkeit', position: 1 }), minPlayers: 2, maxPlayers: 2,
    help: 'Setze abwechselnd Knuddel ein. Wer zuerst vier in einer waagerechten, senkrechten oder diagonalen Reihe hat, gewinnt. Mit Zeitlimit hast du pro Zug 30 Sekunden.',
    onCreate: function (user, data, session) {
      if (!data.options || data.options.opponent !== 'Computer') { return false; }
      events.startComputer(user, { timeout: data.timeout, colour: data.options.colour, level: data.options.level }, session); return true;
    },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
