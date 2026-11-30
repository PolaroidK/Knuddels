// Konfiguriert Menschen- und bewusst gewählte Computerpartien mit Farbwahl.
HOG.ui.createKnuddelAergereDichNichtLobby = function (factory, events) {
  var lobby = factory.create({
    gameId: 'knuddel-aergere-dich-nicht', soundEffects: true, title: 'Knuddel ärgere dich nicht', icon: 'game-fallback', image: 'assets/game-art/knuddel-aergere-dich-nicht-card.png', subtitle: '2–4 Spielende oder Computer', roles: ['Knuddel 1', 'Knuddel 2', 'Knuddel 3', 'Knuddel 4'], minPlayers: 2, maxPlayers: 4,
    options: HOG.core.withAiLevelOption([{ id: 'opponent', label: 'Modus', values: ['Spieler', 'Computer'], default: 'Computer' }, { id: 'playerCount', label: 'Spielerzahl', values: ['2', '3', '4'], default: '2' }, { id: 'finishMode', label: 'Partieende', values: ['Sieg beim ersten Ziel', 'Bis zum letzten Platz'], default: 'Sieg beim ersten Ziel' }, HOG.core.playerColours.option('standard', 'red')], { id: 'opponent', value: 'Computer' }),
    help: 'Würfle eine 6, um einen Knuddel aus dem Haus zu holen. Ziehe um die Außenbahn, schlage andere Knuddel und bringe alle vier exakt in deine Zielbahn. Bereits reservierte Farben sind gesperrt.',
    onCreate: function (user, data, session) { if (!data.options || data.options.opponent !== 'Computer') { return false; } events.startComputer(user, { timeout: data.timeout, playerCount: data.options.playerCount, colour: data.options.colour, finishMode: data.options.finishMode, level: data.options.level }, session); return true; },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
