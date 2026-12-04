// Ermittelt Gewinnanteile, schreibt den Übertrag fort und stößt Auszahlungen an.
HOG.core.createSeasonSettlement = function (storage, person, entries, title, cents, prizePool, tell, now) {
  var ACTIVE_KEY = 'hog:season:active', ARCHIVE_KEY = 'hog:season:archive:', JACKPOT_KEY = 'hog:season:jackpot-cents';
  function archive(season) { if (storage.setObject) { storage.setObject(ARCHIVE_KEY + season.number, season); } }
  function plan(season) {
    var total = cents(season.carryInCents) + cents(season.potCents), carry = Math.floor(total * 20 / 100), available = total - carry, shares = [70, 20, 10], ranked = entries(season, 500).filter(function (entry) { return entry.games > 0; }), payouts = [], index = 0, unassigned = 0;
    while (index < ranked.length && index < 3) { var end = index + 1, group, portion, each, rest; while (end < ranked.length && ranked[end].points === ranked[index].points) { end += 1; } group = ranked.slice(index, end); portion = shares.slice(index, Math.min(3, index + group.length)).reduce(function (sum, share) { return sum + share; }, 0); if (!portion) { break; } each = Math.floor(available * portion / 100 / group.length); rest = Math.round(available * portion / 100) - each * group.length; group.forEach(function (entry) { payouts.push({ userId: String(entry.user.getUserId()), nick: entry.user.getNick(), cents: each, points: entry.points, status: 'pending' }); }); unassigned += rest; index = end; }
    shares.slice(Math.min(index, 3)).forEach(function (share) { unassigned += Math.round(available * share / 100); });
    return { payouts: payouts.filter(function (entry) { return entry.cents > 0; }), carryCents: carry + unassigned };
  }
  function send(season) { (season.payouts || []).forEach(function (payment) { var user, reason; if (payment.status !== 'pending' || !prizePool) { return; } user = person(payment.userId); if (!user) { payment.status = 'failed'; payment.error = 'Gewinner ist nicht erreichbar.'; archive(season); return; } payment.status = 'processing'; archive(season); reason = title(season) + ' – Saisongewinn'; prizePool.pay(user, payment.cents, reason, function () { payment.status = 'paid'; delete payment.error; archive(season); }, function (error) { payment.status = 'failed'; payment.error = String(error || 'Auszahlung fehlgeschlagen.').slice(0, 180); archive(season); }); }); }
  function finish(user, silent, leaderboard) {
    var season = storage.getObject(ACTIVE_KEY, null), ranking, payout, summary, nextPot;
    if (!season || !season.number) { tell(user, 'Es läuft keine Saison.', silent); return null; }
    ranking = leaderboard(season); season.endedAt = now(); season.finalStandings = ranking && ranking.entries ? ranking.entries.map(function (entry) { return { nick: entry.nick, points: entry.points, games: entry.games }; }).slice(0, 20) : []; payout = plan(season); season.payouts = payout.payouts; season.rolloverCents = payout.carryCents; nextPot = storage.getNumber ? cents(storage.getNumber(JACKPOT_KEY, 0)) : 0; if (storage.setNumber) { storage.setNumber(JACKPOT_KEY, payout.carryCents + nextPot); } archive(season); if (storage.deleteObject) { storage.deleteObject(ACTIVE_KEY); } send(season);
    summary = ranking && ranking.entries.length ? ' Endstand: ' + ranking.entries.slice(0, 5).map(function (entry) { return entry.nick + ' (' + entry.points + ')'; }).join(', ') + '.' : ' Keine gewerteten Partien.'; tell(user, 'Saison ' + season.number + ' beendet.' + summary, silent); return season;
  }
  function retry(number) {
    var season = storage.getObject(ARCHIVE_KEY + Number(number), null), changed = 0;
    if (!season || !season.number) { return { error: 'Diese abgeschlossene Saison wurde nicht gefunden.' }; }
    (season.payouts || []).forEach(function (payment) { if (payment.status === 'failed') { payment.status = 'pending'; delete payment.error; changed += 1; } });
    if (!changed) { return { error: 'Für diese Saison liegen keine fehlgeschlagenen Auszahlungen vor.' }; }
    archive(season); send(season); return { message: changed + ' Auszahlung' + (changed === 1 ? '' : 'en') + ' wird erneut versucht.' };
  }
  return { finish: finish, retry: retry };
};
