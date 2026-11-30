// Speichert persönliche, strikt spielgetrennte Ergebnisstatistiken und Ranglisten.
HOG.core.createGameStats = function (userFor) {
  var ROOT_KEY = 'hog:lobby:stats:';
  function key(gameId) { return ROOT_KEY + gameId; }
  function user(id) {
    var userId = Number(id), access, person;
    if (userFor) { return userFor(id); }
    try {
      access = KnuddelsServer.getUserAccess && KnuddelsServer.getUserAccess();
      if (access && access.getUserById && (!access.mayAccess || access.mayAccess(userId))) {
        person = access.getUserById(userId);
        if (person) { return person; }
      }
    } catch (error) {}
    try { return KnuddelsServer.getUser && KnuddelsServer.getUser(userId); } catch (error) { return null; }
  }
  function count(value) { return Math.max(0, Math.floor(Number(value) || 0)); }
  function state(person, gameId) {
    var stored = person.getPersistence().getObject(key(gameId), {}), games = count(stored.games), hasHumanGames = Object.prototype.hasOwnProperty.call(stored, 'humanGames');
    // Ältere Ergebnisstände entstanden, bevor die Gegnerart gespeichert wurde.
    // Sie bleiben als bereits gespielte Partien sichtbar, statt beim neuen Filter zu verschwinden.
    return { games:games, wins:count(stored.wins), draws:count(stored.draws), humanGames:hasHumanGames ? count(stored.humanGames) : games };
  }
  function save(person, gameId, result) {
    var next = state(person, gameId);
    next.games += 1; next.humanGames = (Number(next.humanGames) || 0) + 1; if (result === 'win') { next.wins += 1; } if (result === 'draw') { next.draws += 1; }
    person.getPersistence().setObject(key(gameId), next); person.getPersistence().setNumber(key(gameId) + ':wins', next.wins);
  }
  function update(gameId, userId, result) { var person = user(userId); if (person && person.getPersistence) { save(person, gameId, result); } }
  function leaderboard(gameId) {
    var entries;
    if (typeof UserPersistenceNumbers === 'undefined' || !UserPersistenceNumbers.getSortedEntries) { return []; }
    entries = UserPersistenceNumbers.getSortedEntries(key(gameId) + ':wins') || [];
    return entries.map(function (entry) { return { nick:String(entry.getUser().getNick()), wins:count(entry.getValue()) }; }).sort(function (left, right) {
      if (left.wins !== right.wins) { return right.wins - left.wins; }
      return left.nick < right.nick ? -1 : left.nick > right.nick ? 1 : 0;
    }).slice(0, 5);
  }
  return {
    forUser: function (person, gameId) { return state(person, gameId); },
    recordResult: function (gameId, winnerId, loserId, draw) { if (draw) { update(gameId, winnerId, 'draw'); update(gameId, loserId, 'draw'); } else { update(gameId, winnerId, 'win'); update(gameId, loserId, 'loss'); } },
    leaderboard: leaderboard
  };
};
