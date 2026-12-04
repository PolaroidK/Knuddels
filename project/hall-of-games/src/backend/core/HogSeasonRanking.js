// Liefert Saisonranglisten einschließlich punktloser, aber aktiver Teilnehmer.
HOG.core.createSeasonRanking = function (person, key, title, registration) {
  function entries(season, limit) {
    var values, result, seen = {};
    function item(user, points) { var persistence = user && user.getPersistence ? user.getPersistence() : null; return { user: user, points: points, games: persistence && persistence.getNumber ? persistence.getNumber(key(season, 'games'), 0) : 0 }; }
    if (!season || typeof UserPersistenceNumbers === 'undefined' || !UserPersistenceNumbers.getSortedEntries) { return []; }
    values = UserPersistenceNumbers.getSortedEntries(key(season, 'points'), { ascending: false, count: limit || 500 }) || [];
    result = values.map(function (entry) { var user = entry.getUser(); if (user && registration.isJoined(season, user)) { seen[String(user.getUserId())] = true; return item(user, entry.getValue()); } return null; }).filter(function (entry) { return !!entry; });
    Object.keys(registration.list(season)).forEach(function (id) { var user; if (seen[id]) { return; } user = person(id); if (user) { result.push(item(user, 0)); } });
    return result.sort(function (first, second) { return second.points - first.points; }).slice(0, limit || 500);
  }
  function leaderboard(season) { var source = season, values = entries(source, 5).map(function (entry) { return { nick: entry.user.getNick(), points: entry.points }; }); return source ? { id: 'season', title: title(source), entries: values } : null; }
  return { entries: entries, leaderboard: leaderboard };
};
