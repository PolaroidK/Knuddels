// Konfiguriert die eigene HOG-Lobby für Knuddelcode-Partien.
HOG.ui.createKnuddelcodeLobby = function (factory, events) {
  var lobby = factory.create({
    gameId: 'knuddelcode', soundEffects: true, title: 'Knuddelcode', icon: 'game-fallback', image: 'assets/game-art/knuddelcode-card.jpg', subtitle: '1 gegen 1 oder Computer',
    roles: ['Codeknacker 1', 'Codeknacker 2'], options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Gegner', values: ['Spieler', 'Computer'], default: 'Computer' }, { id: 'mode', label: 'Modus', values: ['Ich rate', 'KI rät meinen Code'], default: 'Ich rate', when: { id: 'opponent', value: 'Computer' } }], { id: 'opponent', value: 'Computer' }), minPlayers: 2, maxPlayers: 2,
    help: 'Im Duell legt ihr beide vier Knuddel fest und ratet gleichzeitig den Code des anderen. Weniger Versuche gewinnen, bei Gleichstand die schnellere Lösung. Helle Punkte stehen für die richtige Figur am richtigen Platz, violette für die richtige Figur am falschen Platz.',
    onCreate: function (user, data, session) { if (!data.options || data.options.opponent !== 'Computer') { return false; } events.startComputer(user, { timeout: data.timeout, level: data.options.level, mode: data.options.mode }, session); return true; },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
