// Baut kompakte Verwaltungs- und Archivdaten für die Saisonansicht auf.
HOG.core.createSeasonOverview = function (storage, registration, entries, title, cents) {
  var NEXT_KEY = 'hog:season:next', ARCHIVE_KEY = 'hog:season:archive:';
  function number(value) { return Math.max(0, Math.round(Number(value) || 0)); }
  function participants(season) {
    var joined = registration.list(season), pending = season.pending || [], result = [];
    Object.keys(joined).forEach(function (id) { var entry = joined[id] || {}; result.push({ userId: id, nick: String(entry.nick || 'Unbekannt').slice(0, 50), joinedAt: number(entry.joinedAt), payment: season.entryFeeCents ? 'eingezahlt' : 'kostenlos' }); });
    Object.keys(pending).forEach(function (id) { var entry = pending[id] || {}; result.push({ userId: id, nick: String(entry.nick || 'Unbekannt').slice(0, 50), joinedAt: number(entry.requestedAt), payment: 'wird eingezogen' }); });
    return result.sort(function (first, second) { return first.joinedAt - second.joinedAt; }).slice(0, 60);
  }
  function details(season, user, phase, prizePool) {
    var id = user && user.getUserId ? String(user.getUserId()) : '';
    return { number: season.number, name: title(season), description: season.description, games: season.games, startAt: season.startAt, endAt: season.endAt, phase: phase, entryFeeCents: cents(season.entryFeeCents), potCents: cents(season.carryInCents) + cents(season.potCents), participantCount: registration.count(season), joined: registration.isJoined(season, user), pending: !!(season.pending && season.pending[id]), availableCents: prizePool && prizePool.availableFor ? prizePool.availableFor(user) : -1, signupEndsAt: season.startAt, participants: participants(season) };
  }
  function history() {
    var last = storage && storage.getNumber ? number(storage.getNumber(NEXT_KEY, 0)) : 0, result = [], index, season;
    for (index = last; index > 0 && result.length < 12; index -= 1) { season = storage.getObject(ARCHIVE_KEY + index, null); if (season && season.number) { result.push({ number: season.number, name: title(season), endedAt: number(season.endedAt), participantCount: registration.count(season), potCents: cents(season.carryInCents) + cents(season.potCents), rolloverCents: cents(season.rolloverCents), standings: (season.finalStandings || []).map(function (entry) { return { nick: String(entry.nick || 'Unbekannt').slice(0, 50), points: number(entry.points), games: number(entry.games) }; }).slice(0, 20), payouts: (season.payouts || []).map(function (entry) { return { nick: String(entry.nick || 'Unbekannt').slice(0, 50), cents: cents(entry.cents), points: number(entry.points), status: entry.status || 'unbekannt', error: String(entry.error || '').slice(0, 180) }; }).slice(0, 12) }); } }
    return result;
  }
  return { details: details, history: history };
};
