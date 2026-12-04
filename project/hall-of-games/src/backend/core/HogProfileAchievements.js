// Pflegt vier voneinander unabhängige, dauerhafte Erfolge für Nutzerprofile.
HOG.core.createProfileAchievements = function (userFor) {
  var ROOT_KEY = 'hog:achievement:', KEYS = { explorer: ROOT_KEY + 'explorer', duels: ROOT_KEY + 'duels', aiWins: ROOT_KEY + 'ai-wins', solo: ROOT_KEY + 'solo-completions' }, LEGACY_PROFILE_KEYS = ['hog:profile:games', 'hog:profile:wins', 'hog:profile:best-streak', 'hog:profile:variety'], HUMAN_MIGRATION_KEY = ROOT_KEY + 'migration:human-v1', STATS_ROOT_KEY = 'hog:lobby:stats:', ENTRIES = [
    { key: KEYS.explorer, name: 'Spielentdecker – Spiele' }, { key: KEYS.duels, name: 'Duellmeister – Siege' }, { key: KEYS.aiWins, name: 'KI-Bezwinger – Siege' }, { key: KEYS.solo, name: 'Solo-Profi – Abschlüsse' }
  ];
  function user(id) {
    var access, userId = Number(id), person;
    if (userFor) { return userFor(id); }
    try { access = KnuddelsServer.getUserAccess && KnuddelsServer.getUserAccess(); person = access && access.getUserById && (!access.mayAccess || access.mayAccess(userId)) ? access.getUserById(userId) : null; } catch (error) { person = null; }
    try { return person || (KnuddelsServer.getUser && KnuddelsServer.getUser(userId)); } catch (error) { return null; }
  }
  function persistence(person) { return person && person.getPersistence ? person.getPersistence() : null; }
  function add(person, key, amount) { var store = persistence(person); return store && store.addNumber ? store.addNumber(key, amount === undefined ? 1 : amount) : 0; }
  function get(person, key) { var store = persistence(person); return store && store.getNumber ? store.getNumber(key, 0) : 0; }
  function set(person, key) { var store = persistence(person); if (store && store.setNumber) { store.setNumber(key, 1); } }
  function gameKey(gameId) { return String(gameId || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function humans(game) { return (game && game.players || []).filter(function (entry) { return entry && !entry.computer; }); }
  function explore(person, gameId) {
    var key = ROOT_KEY + 'explored:' + gameKey(gameId);
    if (person && gameKey(gameId) && !get(person, key)) { set(person, key); add(person, KEYS.explorer); }
  }
  function historicalStats(person, gameId) { var store = persistence(person), fallback = {}; return store && store.getObject ? store.getObject(STATS_ROOT_KEY + gameId, fallback) || fallback : fallback; }
  function migrateHumanHistory(person, gameIds) {
    var store = persistence(person), wins = 0;
    if (!store || !store.getNumber || !store.setNumber || store.getNumber(HUMAN_MIGRATION_KEY, 0)) { return false; }
    (gameIds || []).forEach(function (gameId) { var stats = historicalStats(person, gameId), amount = Math.max(0, Math.floor(Number(stats.wins) || 0)); explore(person, gameId); wins += amount; });
    if (wins) { add(person, KEYS.duels, wins); }
    store.setNumber(HUMAN_MIGRATION_KEY, 1); return true;
  }
  function removeLegacyEntries(profiles) {
    if (!profiles.getAppProfileEntry || !profiles.removeEntry) { return; }
    LEGACY_PROFILE_KEYS.forEach(function (key) { var entry = profiles.getAppProfileEntry(key); if (entry) { profiles.removeEntry(entry); } });
  }
  function install() {
    var toplists = KnuddelsServer.getToplistAccess && KnuddelsServer.getToplistAccess(), profiles = KnuddelsServer.getAppProfileEntryAccess && KnuddelsServer.getAppProfileEntryAccess();
    if (!toplists || !profiles || !toplists.createOrUpdateToplist || !profiles.createOrUpdateEntry || typeof ToplistDisplayType === 'undefined') { return false; }
    removeLegacyEntries(profiles);
    ENTRIES.forEach(function (entry) { profiles.createOrUpdateEntry(toplists.createOrUpdateToplist(entry.key, entry.name), ToplistDisplayType.ValueAndRank); });
    return true;
  }
  function record(gameId, game, winnerId) {
    var players, winner, hasComputer;
    if (!game || game.phase !== 'finished' || game.profileAchievementsRecorded) { return false; }
    players = humans(game); if (!players.length) { return false; }
    game.profileAchievementsRecorded = true; players.forEach(function (entry) { explore(user(entry.id), gameId); });
    if (game.solo) { if (!game.abandoned) { add(user(players[0].id), KEYS.solo); } return true; }
    winner = user(winnerId); hasComputer = (game.players || []).some(function (entry) { return entry && entry.computer; });
    if (winner) { add(winner, hasComputer ? KEYS.aiWins : KEYS.duels); }
    return true;
  }
  return { install: install, record: record, migrateHumanHistory: migrateHumanHistory, keys: KEYS };
};
