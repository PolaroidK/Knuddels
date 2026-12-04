// Speichert die persönliche Solo-Bestleistung getrennt von Mehrspielerstatistiken.
HOG.core.createSoloStats = function (userFor) {
  var ROOT_KEY = 'hog:lobby:stats:';
  function key(gameId) { return ROOT_KEY + gameId + ':solo-best'; }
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
  function score(moves, seconds) { return 1000000 - Number(moves) * 1000 - Math.min(Number(seconds), 999); }
  function record(gameId, userId, moves, seconds) {
    var person = user(userId), persistence, next, previous;
    if (!person || !person.getPersistence) { return false; }
    persistence = person.getPersistence(); next = score(moves, seconds); previous = persistence.getNumber(key(gameId), 0);
    if (next <= previous) { return false; }
    persistence.setNumber(key(gameId), next); return true;
  }
  function leaderboard(gameId) {
    var entries;
    if (typeof UserPersistenceNumbers === 'undefined' || !UserPersistenceNumbers.getSortedEntries) { return []; }
    entries = UserPersistenceNumbers.getSortedEntries(key(gameId)) || [];
    return entries.slice(0, 5).map(function (entry) { var value = entry.getValue(), difference = 1000000 - value; return { nick: entry.getUser().getNick(), moves: Math.floor(difference / 1000), seconds: difference % 1000 }; });
  }
  return { record: record, leaderboard: leaderboard, score: score };
};
