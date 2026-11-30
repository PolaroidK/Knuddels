// Konfiguriert die Solo-Lobby von Knuddelversi vor dem Öffnen des Bretts.
HOG.ui.createReversiLobby = function (factory, events) {
  var lobby = factory.create({
    gameId: 'reversi', soundEffects: true, title: 'Knuddelversi', icon: 'game-fallback', image: 'assets/game-art/knuddelversi-card.png', subtitle: 'Solo gegen Computer', roles: ['Spieler'], playerChoice: false, solo: true, minPlayers: 1, maxPlayers: 1,
    options: HOG.core.withAiLevelOption([HOG.core.playerColours.option('standard', 'blue', false)]),
    help: 'Schließe gegnerische Knuddel mit deiner eigenen Farbe ein, damit sie sich drehen. Wer am Ende die meisten Felder beherrscht, gewinnt.',
    onCreate: function (user, data, session) { events.startComputer(user, data && data.options || {}, session); return true; }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
