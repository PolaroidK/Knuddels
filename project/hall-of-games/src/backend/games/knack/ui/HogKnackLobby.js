// Konfiguriert reine Menschen- oder bewusst festgelegte Computerpartien für Knack.
HOG.ui.createKnackLobby = function (factory, events) {
  var lobby = factory.create({
    gameId: 'knack', soundEffects: true, title: 'Knack', icon: 'game-fallback', image: 'assets/game-art/knack-card.jpg', subtitle: '2–4 Spielende oder Computer', roles: ['Karte 1', 'Karte 2', 'Karte 3', 'Karte 4'], minPlayers: 2, maxPlayers: 4,
    options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Modus', values: ['Spieler', 'Computer'], default: 'Computer' }, { id: 'playerCount', label: 'Spielerzahl', values: ['2', '3', '4'], default: '2' }, HOG.core.playerColours.option('standard', 'red')], { id: 'opponent', value: 'Computer' }),
    help: 'Tausche eine Karte oder alle drei, schiebe oder klopfe. Gezählt wird nur deine beste Farbe. Wer klopft, setzt aus; alle anderen haben noch einen Zug. Jede Farbe ist für eine Partie genau einmal reserviert.',
    onCreate: function (user, data, session) { if (!data.options || data.options.opponent !== 'Computer') { return false; } events.startComputer(user, { timeout: data.timeout, playerCount: data.options.playerCount, colour: data.options.colour, level: data.options.level }, session); return true; },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
