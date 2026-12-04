// Konfiguriert die eigene HOG-Lobby für die 8-Ball-Variante.
HOG.ui.createPoolLobby = function (factory, events, config) {
  config = config || {};
  var allEvents = config.events || [events];
  function eventsFor(data) { return config.eventForVariant ? config.eventForVariant(data && data.variant) : events; }
  var lobby = factory.create({
    gameId: config.gameId || 'billiard', title: config.title || 'Billard', icon: 'billiard', image: 'assets/game-art/billiard-catalog.jpg', subtitle: config.subtitle || '8-Ball', roles: [], variants: config.variants || [{ id: 'eight-ball', label: '8-Ball' }], ruleVariants: config.ruleVariants, minPlayers: 2, maxPlayers: 2,
    help: config.help || 'Ordne dir Volle oder Halbe zu und versenke anschließend die schwarze Acht. Die Turnierregeln lassen sich für eure Runde einzeln festlegen. Nach einem Foul platzierst du die Weiße frei. Mit Zeitlimit hast du pro Zug 20 Sekunden.',
    options: config.options || HOG.core.withAiLevelOption([
      { id: 'opponent', label: 'Gegner', values: ['Spieler', 'Computer'], default: 'Computer' },
      { id: 'callShot', label: 'Ansagepflicht', type: 'toggle', default: false },
      { id: 'safetyShots', label: 'Sicherheitsstöße', type: 'toggle', default: false },
      { id: 'allFouls', label: 'Bande nach Kontakt', type: 'toggle', default: false },
      { id: 'eightOpposite', label: 'Acht gegenüber letztem Loch', type: 'toggle', default: false }
    ], { id: 'opponent', value: 'Computer' }, { label: 'Stärke', position: 1 }),
    onCreate: function (user, data, session) {
      var options = data.options || {}, selectedEvents = eventsFor(data);
      if (config.startSolo && config.startSolo(user, data, session)) { return true; }
      if (options.opponent !== 'Computer') { return false; }
      selectedEvents.startComputer(user, config.settings ? config.settings(options, data) : { level: HOG.core.aiLevels.normalize(options.level), timeout: data.timeout, callShot: !!options.callShot, safetyShots: !!options.safetyShots, allFouls: !!options.allFouls, eightOpposite: !!options.eightOpposite }, session); return true;
    },
    onStarted: function (entry, sessions) { eventsFor(entry.settings).startFromLobby(entry, sessions); }
  });
  return {
    open: function (user) {
      var running = allEvents.filter(function (entry) { return entry.hasGame(user); })[0];
      return running ? running.restore(user) : lobby.open(user);
    },
    onEventReceived: lobby.onEventReceived,
    onUserLeft: function (user) { allEvents.forEach(function (entry) { entry.onUserLeft(user); }); lobby.onUserLeft(user); },
    close: lobby.close,
    joinFromLink: lobby.joinFromLink,
    getOpenGames: lobby.getOpenGames,
    recordResult: lobby.recordResult,
    releasePlayers: lobby.releasePlayers, leaderboard: lobby.leaderboard, drain: lobby.drain,
    notifyShutdown: function () { lobby.notifyShutdown(); allEvents.forEach(function (entry) { entry.notifyShutdown(); }); },
    activeGameCount: function () { return allEvents.reduce(function (count, entry) { return count + entry.activeGameCount(); }, 0); }
  };
};
