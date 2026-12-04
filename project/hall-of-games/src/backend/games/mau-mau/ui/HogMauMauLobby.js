// Konfiguriert Mau-Mau-Lobbys mit menschlichen oder Computer-Mitspielenden.
HOG.ui.createMauMauLobby = function (factory, events) {
  var lobby = factory.create({
    gameId: 'mau-mau', soundEffects: true, title: 'Mau-Mau', icon: 'game-fallback', image: 'assets/game-art/mau-mau-catalog-card-v1.png', subtitle: '2–4 Spielende oder Computer', roles: ['Karte 1', 'Karte 2', 'Karte 3', 'Karte 4'], minPlayers: 2, maxPlayers: 4,
    options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Modus', values: ['Spieler', 'Computer'], default: 'Computer' }, { id: 'playerCount', label: 'Spielerzahl', values: ['2', '3', '4'], default: '2' }, { id: 'stacking', label: '7er stapeln', values: ['Ein', 'Aus'], default: 'Ein' }, HOG.core.playerColours.option('standard', 'red')], { id: 'opponent', value: 'Computer' }),
    help: 'Lege Farbe oder Wert ab, wähle nach dem Buben die Farbe und werde deine Handkarten los. 7 zieht zwei, 8 setzt aus, Ass dreht die Richtung. Mit einer Karte musst du Mau rufen.',
    onCreate: function (user, data, session) { if (!data.options || data.options.opponent !== 'Computer') { return false; } events.startComputer(user, { timeout: data.timeout, playerCount: data.options.playerCount, stacking: data.options.stacking === 'Ein', colour: data.options.colour, level: data.options.level }, session); return true; },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
