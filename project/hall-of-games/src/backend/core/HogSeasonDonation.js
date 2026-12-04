// Verwaltet freiwillige, bestätigte Spenden für den Starttopf der nächsten Saison.
HOG.core.createSeasonDonation = function (storage, prizePool, clock) {
  var POT_KEY = 'hog:season:jackpot-cents', PENDING_KEY = 'hog:season:donation-pending', HISTORY_KEY = 'hog:season:donation-history', TEMPLATES_KEY = 'hog:season:donation-thanks', LEVELS = [
    { key: 'one', minimumCents: 100, label: 'Ab 1 Knuddel', text: '💜 _Hall of Games:_ {{supporter}} unterstützt die nächste Saison mit {{amount}} Knuddel. Danke für deinen Beitrag!' },
    { key: 'ten', minimumCents: 1000, label: 'Ab 10 Knuddel', text: '✨ _Hall of Games:_ {{supporter}} stärkt den Saisonstart mit {{amount}} Knuddel. Vielen lieben Dank!' },
    { key: 'fifty', minimumCents: 5000, label: 'Ab 50 Knuddel', text: '🏆 _Hall of Games:_ {{supporter}} macht die nächste Saison mit {{amount}} Knuddel noch größer. Was für eine Unterstützung!' },
    { key: 'hundred', minimumCents: 10000, label: 'Ab 100 Knuddel', text: '👑 _Hall of Games:_ {{supporter}} trägt die nächste Saison mit beeindruckenden {{amount}} Knuddel. Riesigen Dank!' }
  ];
  function now() { return clock ? clock() : Date.now(); }
  function store() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function cents(value) { return Math.max(0, Math.round(Number(value) || 0)); }
  function read(key, fallback) { var value = store(), parsed; if (!value || !value.getString) { return fallback; } try { parsed = JSON.parse(value.getString(key, '')); } catch (error) { parsed = fallback; } return parsed; }
  function write(key, value) { var target = store(); if (target && target.setString) { target.setString(key, JSON.stringify(value)); return true; } return false; }
  function pending() { var value = read(PENDING_KEY, {}); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
  function history() { var value = read(HISTORY_KEY, []); return Array.isArray(value) ? value.filter(function (entry) { return entry && typeof entry.nick === 'string' && cents(entry.cents) >= 100; }).slice(0, 20) : []; }
  function pot() { var value = store(); return value && value.getNumber ? cents(value.getNumber(POT_KEY, 0)) : 0; }
  function amount(value) { var whole = Math.floor(value / 100), rest = value % 100; return whole + ',' + (rest < 10 ? '0' : '') + rest; }
  function validTemplate(entry, level) { return entry && entry.key === level.key && typeof entry.text === 'string' && entry.text.length >= 24 && entry.text.length <= 300 && entry.text.indexOf('{{supporter}}') >= 0 && entry.text.indexOf('{{amount}}') >= 0; }
  function templates() {
    var stored = read(TEMPLATES_KEY, null);
    return LEVELS.map(function (level, index) { var entry = Array.isArray(stored) && stored[index]; return { key: level.key, minimumCents: level.minimumCents, label: level.label, text: validTemplate(entry, level) ? entry.text : level.text }; });
  }
  function saveTemplates(next) {
    if (!Array.isArray(next) || next.length !== LEVELS.length || !LEVELS.every(function (level, index) { return validTemplate(next[index], level); })) { return { error: 'Für alle vier Stufen werden Texte mit {{supporter}} und {{amount}} benötigt.' }; }
    if (!write(TEMPLATES_KEY, next.map(function (entry) { return { key: entry.key, text: entry.text.replace(/^\s+|\s+$/g, '') }; }))) { return { error: 'Die Würdigungen konnten nicht gespeichert werden.' }; }
    return { templates: templates(), message: 'Die Würdigungen für Saisonunterstützungen sind gespeichert.' };
  }
  function templateFor(value) { return templates().filter(function (entry) { return value >= entry.minimumCents; }).pop() || templates()[0]; }
  function announce(user, value) { var bot, nick = user && user.getNick ? user.getNick() : 'einen Spieler', profile = user && user.getProfileLink ? user.getProfileLink(nick) : nick, template = templateFor(value); try { bot = KnuddelsServer.getDefaultBotUser && KnuddelsServer.getDefaultBotUser(); if (bot && bot.sendPublicMessage) { bot.sendPublicMessage(template.text.replace(/\{\{supporter\}\}/g, profile).replace(/\{\{amount\}\}/g, amount(value))); } } catch (error) {} }
  function status(user) { var id = user && user.getUserId ? String(user.getUserId()) : '', current = pending(); return { potCents: pot(), availableCents: prizePool && prizePool.availableFor ? prizePool.availableFor(user) : -1, pending: !!current[id], history: history().slice(0, 5) }; }
  function donate(user, amount, settled) {
    var target = store(), value = cents(amount), id = user && user.getUserId ? String(user.getUserId()) : '', open = pending(), started;
    function notify(result) { if (typeof settled === 'function') { settled(result); } }
    if (!id || !target || !target.getNumber || !target.setNumber || !prizePool) { return { error: 'Spenden für die nächste Saison sind derzeit nicht verfügbar.' }; }
    if (value < 100 || value > 100000) { return { error: 'Bitte unterstütze die nächste Saison mit mindestens 1 und höchstens 1.000 Knuddel.' }; }
    if (open[id]) { return { error: 'Deine Spende wird gerade verarbeitet. Bitte nicht erneut senden.' }; }
    open[id] = { at: now(), cents: value }; if (!write(PENDING_KEY, open)) { return { error: 'Die Spende konnte nicht vorbereitet werden.' }; }
    started = prizePool.collect(user, value, 'Hall of Games – Spende für die nächste Saison', function () { var current = pending(), entries, at = now(); if (!current[id]) { return; } delete current[id]; write(PENDING_KEY, current); target.setNumber(POT_KEY, pot() + value); entries = [{ nick: String(user.getNick()).slice(0, 50), cents: value, at: at }].concat(history()).slice(0, 20); write(HISTORY_KEY, entries); announce(user, value); notify({ message: 'Danke, deine Spende wurde dem Topf der nächsten Saison gutgeschrieben.' }); }, function (error) { var current = pending(); if (current[id]) { delete current[id]; write(PENDING_KEY, current); } notify({ error: String(error || 'Deine Spende konnte nicht eingezogen werden.') }); });
    return started === false ? { error: 'Die Spende konnte nicht gestartet werden. Bitte prüfe dein Knuddel-Tageslimit.' } : { pending: true, message: 'Deine Spende wird eingezogen und dem nächsten Saison-Topf gutgeschrieben.' };
  }
  return { status: status, donate: donate, pot: pot, templates: templates, saveTemplates: saveTemplates };
};
