// Behandelt die bis zum festen Saisonstart offene Teilnahme.
HOG.core.createSeasonRegistration = function (read, save, phase, title, cents, prizePool, tell, now) {
  function list(season) { return season.participants || {}; }
  function isJoined(season, user) { return !!(season && user && user.getUserId && list(season)[String(user.getUserId())]); }
  function count(season) { return Object.keys(list(season)).length; }
  function register(user) {
    var season = read(), id, fee, reason, requestedAt, failureMessage = '', started;
    if (!season) { return { error: 'Zurzeit ist keine Saison zur Anmeldung geöffnet.' }; }
    if (phase(season) !== 'registration') { return { error: 'Die Anmeldung ist seit Saisonstart geschlossen.' }; }
    id = String(user.getUserId());
    if (isJoined(season, user)) { return { error: 'Du bist bereits für diese Saison angemeldet.' }; }
    if (season.pending && season.pending[id]) { return { error: 'Dein Einsatz wird gerade verarbeitet.' }; }
    fee = cents(season.entryFeeCents);
    if (!fee) { season.participants[id] = { nick: user.getNick(), joinedAt: now() }; save(season); return { ok: true, message: 'Du bist für ' + title(season) + ' angemeldet.' }; }
    if (!prizePool) { return { error: 'Der Saison-Topf ist derzeit nicht verfügbar.' }; }
    requestedAt = now(); season.pending = season.pending || {}; season.pending[id] = { requestedAt: requestedAt, nick: user.getNick() }; save(season); reason = title(season) + ' – Teilnahme';
    started = prizePool.collect(user, fee, reason, function () { var current = read(), pending; if (!current || current.number !== season.number) { return; } pending = current.pending && current.pending[id]; if (!pending || (pending.requestedAt && pending.requestedAt !== requestedAt) || current.participants[id]) { return; } delete current.pending[id]; current.participants[id] = { nick: user.getNick(), joinedAt: requestedAt }; current.potCents = cents(current.potCents) + fee; save(current); tell(user, 'Du bist für ' + title(current) + ' angemeldet.'); }, function (error) { var current = read(), pending; failureMessage = String(error || 'Dein Einsatz konnte nicht eingezogen werden.'); if (current && current.number === season.number) { pending = current.pending && current.pending[id]; if (pending && (!pending.requestedAt || pending.requestedAt === requestedAt)) { delete current.pending[id]; save(current); } } tell(user, failureMessage); });
    if (started === false) { return { error: failureMessage || 'Der Einsatz konnte nicht gestartet werden. Bitte prüfe dein Knuddel-Tageslimit.' }; }
    return { ok: true, pending: true, message: 'Der Einsatz wird eingezogen. Danach bist du verbindlich angemeldet.' };
  }
  return { list: list, isJoined: isJoined, count: count, register: register };
};
