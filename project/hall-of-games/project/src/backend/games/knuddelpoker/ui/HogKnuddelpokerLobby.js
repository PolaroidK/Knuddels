// Konfiguriert die eigenständige Knuddelpoker-Lobby.
HOG.ui.createKnuddelpokerLobby = function (factory, events) {
  var lobby = factory.create({ gameId: 'knuddelpoker', soundEffects: true, title: 'Knuddelpoker', icon: 'game-fallback', image: 'assets/game-art/knuddelpoker-catalog-card-v1.png', subtitle: '2–4 Spielende oder Computer', roles: ['Pokerhand 1', 'Pokerhand 2', 'Pokerhand 3', 'Pokerhand 4'], minPlayers: 2, maxPlayers: 4,
    options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Modus', values: ['Spieler', 'Computer'], default: 'Computer' }, { id: 'playerCount', label: 'Spielerzahl', values: ['2', '3', '4'], default: '2', when: { id: 'opponent', value: 'Spieler' } }, HOG.core.playerColours.option()], { id: 'opponent', value: 'Computer' }),
    help: 'Sieben Runden Würfelpoker: Bis zu dreimal würfeln, Würfel halten und die stärkste Hand sichern. Die beste Hand je Runde sammelt Punkte.',
    onCreate: function (user, data, session) { if (data.options && data.options.opponent === 'Computer') { HOG.core.playerColours.remember(user.getUserId(), data.options.colour); events.startComputer(user, session, data.options.level); return true; } return false; }, onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
