// Konfiguriert die eigene Knuddelmory-Lobby samt optionaler Computerpartie.
HOG.ui.createKnuddelmoryLobby = function (factory, events) {
  var lobby = factory.create({ gameId: 'knuddelmory', soundEffects: true, title: 'Knuddelpärchen', icon: 'knuddelmory', image: 'assets/game-art/knuddelmory-catalog.jpg', subtitle: '1 gegen 1, Computer oder allein', roles: ['Spieler 1', 'Spieler 2'], minPlayers: 2, maxPlayers: 2,
    help: 'Deckt abwechselnd zwei Karten auf. Ein Pärchen bleibt bei dir und du bist erneut dran. Ohne Treffer drehen sich die Karten nach 1,5 Sekunden zurück. Mit Zeitlimit hast du 30 Sekunden je Zug. Gegen den Computer bestimmt die Stärke sein Gedächtnis und seine Trefferquote.',
    options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Gegner', values: ['Spieler', 'Computer', 'Allein'], default: 'Computer' }, { id: 'fieldSize', label: 'Feldgröße', values: ['Klein 4 × 4 (8 Paare)', 'Normal 8 × 4 (16 Paare)', 'Groß 8 × 6 (24 Paare)'], default: 'Normal 8 × 4 (16 Paare)' }], { id: 'opponent', value: 'Computer' }, { label: 'Stärke', position: 1 }),
    onCreate: function (user, data, session) { var options = data.options || {}, fieldSize = options.fieldSize === 'Klein 4 × 4 (8 Paare)' ? 'small' : options.fieldSize === 'Groß 8 × 6 (24 Paare)' ? 'large' : 'normal'; if (options.opponent === 'Allein') { events.startSolo(user, { timeout: false, fieldSize: fieldSize }, session); return true; } if (options.opponent !== 'Computer') { return false; } events.startComputer(user, { level: HOG.core.aiLevels.normalize(options.level), timeout: data.timeout, fieldSize: fieldSize }, session); return true; },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
