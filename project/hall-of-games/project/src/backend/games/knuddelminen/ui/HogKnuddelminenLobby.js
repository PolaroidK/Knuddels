// Konfiguriert die Knuddelminen-Lobby für Alleinpartien und Duelle.
HOG.ui.createKnuddelminenLobby = function (factory, events) {
  var lobby = factory.create({ gameId: 'knuddelminen', soundEffects: true, title: 'Knuddelminen', icon: 'game-fallback', image: 'assets/game-art/knuddelminen-card-v1.png', subtitle: 'Allein oder im Duell minenräumen', roles: ['Minenräumer', 'Minenräumer'], minPlayers: 2, maxPlayers: 2,
    options: [{ id: 'opponent', label: 'Modus', values: ['Allein', 'Spieler'], default: 'Allein' }, { id: 'difficulty', label: 'Minenfeld', values: ['easy', 'normal', 'hard'], labels: { easy: 'Entspannt · 8 × 8', normal: 'Klassisch · 10 × 10', hard: 'Profi · 12 × 12' }, default: 'normal' }],
    help: 'Wähle „Allein“ für ein klassisches Minenfeld gegen die Uhr oder „Spieler“ für ein paralleles Duell. Der erste Klick bleibt sicher. Im Duell gewinnt, wer mehr sichere Felder aufdeckt; bei Gleichstand entscheidet die schnellere abgeschlossene Partie.',
    onCreate: function (user, data, session) { var options = data.options || {}; if (options.opponent !== 'Allein') { return false; } events.startSolo(user, { difficulty: options.difficulty }, session); return true; },
    onStarted: function (entry, sessions) { events.startFromLobby(entry, sessions); }
  });
  return HOG.core.createMatchLobbyFacade(lobby, events);
};
