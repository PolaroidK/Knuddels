// Verwaltet intern zugeordnete Saisonmittel; die echten Knuddel bleiben beim App-Bot.
HOG.core.createHogReserve = function (storage, ownerId, clock) {
  var OWNER_ID = String(ownerId || '30807197'), JACKPOT_KEY = 'hog:season:jackpot-cents', FUNCTION_KEY = 'hog:reserve:function-cents', LEDGER_KEY = 'hog:reserve:ledger';
  function store() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function now() { return clock ? clock() : Date.now(); }
  function cents(value) { return Math.max(0, Math.round(Number(value) || 0)); }
  function owner(user) { return !!(user && user.getUserId && String(user.getUserId()) === OWNER_ID); }
  function number(key) { var value = store(); return value && value.getNumber ? cents(value.getNumber(key, 0)) : 0; }
  function saveNumber(key, value) { var target = store(); if (target && target.setNumber) { target.setNumber(key, cents(value)); return true; } return false; }
  function ledger() { var target = store(), value = target && target.getObject ? target.getObject(LEDGER_KEY, []) : []; return Array.isArray(value) ? value.filter(function (entry) { return entry && entry.cents > 0 && entry.action; }).slice(0, 30) : []; }
  function record(action, value, note) { var target = store(), entries = [{ action: action, cents: value, note: String(note || '').replace(/^\s+|\s+$/g, '').slice(0, 120), at: now() }].concat(ledger()).slice(0, 30); if (target && target.setObject) { target.setObject(LEDGER_KEY, entries); } }
  function status() { return { seasonCarryCents: number(JACKPOT_KEY), functionCents: number(FUNCTION_KEY), ledger: ledger() }; }
  function move(user, action, amount, note) {
    var value = cents(amount), current, next;
    if (!owner(user)) { return { error: 'Diese Reserveverwaltung ist ausschließlich für Polaroid freigegeben.' }; }
    if (value < 100) { return { error: 'Bitte verschiebe mindestens 1 Knuddel.' }; }
    if (action === 'deposit') { current = number(JACKPOT_KEY); if (value > current) { return { error: 'Der Saisonübertrag reicht für diese Reservierung nicht aus.' }; } if (!saveNumber(JACKPOT_KEY, current - value) || !saveNumber(FUNCTION_KEY, number(FUNCTION_KEY) + value)) { return { error: 'Die Reserve konnte nicht gespeichert werden.' }; } record('eingelagert', value, note); return { message: 'Die Saisonmittel wurden der Funktionsreserve zugeordnet.' }; }
    if (action === 'restore') { current = number(FUNCTION_KEY); if (value > current) { return { error: 'Die Funktionsreserve reicht für diese Freigabe nicht aus.' }; } next = number(JACKPOT_KEY) + value; if (!saveNumber(FUNCTION_KEY, current - value) || !saveNumber(JACKPOT_KEY, next)) { return { error: 'Die Freigabe konnte nicht gespeichert werden.' }; } record('freigegeben', value, note); return { message: 'Die Mittel stehen wieder für die nächste Saison bereit.' }; }
    return { error: 'Diese Reserveaktion ist nicht verfügbar.' };
  }
  function spend(user, amount, note) {
    var value = cents(amount), current;
    if (!owner(user)) { return { error: 'Diese Reserveverwaltung ist ausschließlich für Polaroid freigegeben.' }; }
    if (value < 100) { return { error: 'Bitte zahle mindestens 1 Knuddel aus.' }; }
    current = number(FUNCTION_KEY);
    if (value > current) { return { error: 'Die Funktionsreserve reicht für diese Auszahlung nicht aus.' }; }
    if (!saveNumber(FUNCTION_KEY, current - value)) { return { error: 'Die Auszahlung konnte nicht in der Reserve verbucht werden.' }; }
    record('ausgezahlt', value, note);
    return { message: 'Die Auszahlung wurde in der Funktionsreserve verbucht.' };
  }
  return { isOwner: owner, status: status, deposit: function (user, amount, note) { return move(user, 'deposit', amount, note); }, restore: function (user, amount, note) { return move(user, 'restore', amount, note); }, spend: spend };
};
