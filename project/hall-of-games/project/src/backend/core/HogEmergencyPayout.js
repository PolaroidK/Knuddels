// Zahlt im Ausnahmefall ausschließlich Mittel aus Polaroids Funktionsreserve aus.
HOG.core.createEmergencyPayout = function (prizePool, reserve, storage, ownerId, clock) {
  var OWNER_ID = String(ownerId || '30807197'), LEDGER_KEY = 'hog:emergency-payout:ledger', pending = {};
  function store() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function now() { return clock ? clock() : Date.now(); }
  function owner(user) { return !!(user && user.getUserId && String(user.getUserId()) === OWNER_ID); }
  function cents(text) { var value = Number(String(text || '').replace(',', '.')); return isFinite(value) ? Math.round(value * 100) : 0; }
  function tell(user, text) { var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null; if (bot && bot.sendPrivateMessage) { bot.sendPrivateMessage(text, [user]); } }
  function entries() { var value = store(), saved = value && value.getObject ? value.getObject(LEDGER_KEY, []) : []; return Array.isArray(saved) ? saved.slice(0, 30) : []; }
  function record(entry) { var value = store(); if (value && value.setObject) { value.setObject(LEDGER_KEY, [entry].concat(entries()).slice(0, 30)); } }
  function recipient(nick) {
    var access = KnuddelsServer.getUserAccess ? KnuddelsServer.getUserAccess() : null, id;
    if (!access || !access.exists || !access.getUserId || !access.getUserById || !access.exists(nick)) { return null; }
    id = access.getUserId(nick);
    if (!id || (access.mayAccess && !access.mayAccess(id))) { return null; }
    return access.getUserById(id);
  }
  function command(user, params) {
    var parts, nick, value, target, key, settled = false, budget;
    if (!owner(user)) { return false; }
    parts = String(params || '').replace(/^\s+|\s+$/g, '').split(/\s+/);
    value = cents(parts.pop()); nick = parts.join(' ');
    if (!nick || value < 100 || value > 100000) { tell(user, 'Syntax: /hogpay <Nick> <Betrag> (1 bis 1.000 Knuddel)'); return false; }
    target = recipient(nick);
    if (!target) { tell(user, 'Der Empfänger ist nicht erreichbar.'); return false; }
    budget = reserve && reserve.status ? reserve.status().functionCents : 0;
    if (value > budget) { tell(user, 'Die Funktionsreserve reicht für diese Auszahlung nicht aus.'); return false; }
    key = String(target.getUserId ? target.getUserId() : nick) + ':' + value;
    if (pending[key]) { tell(user, 'Diese Auszahlung wird bereits verarbeitet.'); return false; }
    pending[key] = true;
    function finish(status, error) {
      var result;
      if (settled) { return; }
      settled = true; delete pending[key];
      if (status === 'paid') { result = reserve.spend(user, value, 'Notfallauszahlung an ' + nick); status = result && result.error ? 'paid-unbooked' : 'paid'; error = result && result.error; }
      record({ status: status, nick: nick, userId: target.getUserId ? target.getUserId() : null, cents: value, error: error || null, at: now() });
      tell(user, status === 'paid' ? 'Notfallauszahlung an ' + nick + ' wurde bestätigt.' : status === 'paid-unbooked' ? 'Auszahlung bestätigt, aber die Reservebuchung muss geprüft werden.' : 'Die Notfallauszahlung ist fehlgeschlagen; es wurde nichts aus der Reserve abgebucht.');
    }
    if (!prizePool || !prizePool.pay || !prizePool.pay(target, value, 'Hall of Games – Notfallauszahlung', function () { finish('paid'); }, function (error) { finish('failed', error); })) { finish('failed', 'Auszahlung konnte nicht gestartet werden.'); }
    return true;
  }
  return { command: command, isOwner: owner };
};
