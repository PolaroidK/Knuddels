// Konfiguriert Knuffeln für zwei, drei oder vier Menschen beziehungsweise den Computer.
HOG.ui.createKnuffelnLobby = function (factory, events) {
  var lobby = factory.create({ gameId: 'knuffeln', soundEffects: true, title: 'Knuffeln', icon: 'game-fallback', image: 'assets/game-art/knuffeln-card.jpg', subtitle: '2–4 Spieler oder Computer', roles: ['Würfler 1', 'Würfler 2', 'Würfler 3', 'Würfler 4'], minPlayers: 2, maxPlayers: 4,
    options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Modus', values: ['Spieler', 'Computer'], default: 'Computer' }, { id: 'playerCount', label: 'Spielerzahl', values: ['2', '3', '4'], default: '2', when: { id: 'opponent', value: 'Spieler' } }, HOG.core.playerColours.option()], { id: 'opponent', value: 'Computer' }),
    help: 'Vor dem Erstellen wählst du eine Runde mit zwei, drei oder vier Personen. Alle würfeln nacheinander bis zu dreimal und tragen danach eine Kombination ein. Gegen den Computer beginnt die Partie sofort.',
    onCreate: function (user, data, session) { if (data.options && data.options.opponent === 'Computer') { HOG.core.playerColours.remember(user.getUserId(), data.options.colour); events.startComputer(user, session, data.options.level); return true; } return false; },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
