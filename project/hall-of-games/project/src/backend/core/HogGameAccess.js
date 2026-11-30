// Verwaltet MCM-Sperren für registrierte Spiele und schützt deren Launcher zentral.
HOG.core.createGameAccess = function (registry, storage) {
  var KEY = 'hog:locked-game-ids', changedListener = null;
  function persistence() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function tell(user, text) { var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null; if (bot && bot.sendPrivateMessage) { bot.sendPrivateMessage(text, [user]); } }
  function ids() {
    var value = persistence(), stored, parsed;
    if (!value || !value.getString) { return []; }
    stored = value.getString(KEY, '[]'); try { parsed = JSON.parse(stored); } catch (error) { return []; }
    return Array.isArray(parsed) ? parsed.filter(function (id, index) { return typeof id === 'string' && parsed.indexOf(id) === index; }) : [];
  }
  function save(next) { var value = persistence(); if (value && value.setString) { value.setString(KEY, JSON.stringify(next)); } }
  function normal(value) { return String(value || '').toLowerCase().replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' '); }
  function games() { return registry.list(); }
  function number(entry) { return games().indexOf(entry) + 1; }
  function game(title) { var wanted = normal(title), entries = games(), byNumber = /^\d+$/.test(wanted) ? entries[Number(wanted) - 1] : null; return byNumber || entries.filter(function (entry) { return normal(entry.title) === wanted; })[0] || null; }
  function overview() { return games().map(function (entry) { return { id: entry.id, title: entry.title, number: number(entry), locked: ids().indexOf(entry.id) !== -1 }; }); }
  function denied(user, gameId) { if (ids().indexOf(String(gameId)) === -1) { return false; } tell(user, 'Dieses Spiel ist derzeit leider gesperrt.'); return true; }
  function moderator(user) { return !!(user && user.isChannelModerator && user.isChannelModerator()); }
  function needsModerator(user) { if (!moderator(user)) { if (user) { tell(user, 'Dieser Befehl ist nur für Channelmoderatoren verfügbar.'); } return true; } return false; }
  function locked(user) { var entries, names; if (needsModerator(user)) { return null; } entries = games().filter(function (entry) { return ids().indexOf(entry.id) !== -1; }); names = entries.map(function (entry) { return entry.title; }); tell(user, names.length ? 'Derzeit gesperrt: ' + entries.map(function (entry) { return entry.title + ' [ID: ' + number(entry) + ']'; }).join(', ') + '.' : 'Derzeit ist kein Spiel gesperrt.'); return names; }
  function link(label, command) { return '°>' + label + '|/' + command + '<°'; }
  function gameLine(entry) { var id = number(entry), locked = ids().indexOf(entry.id) !== -1, action = locked ? link('freigeben', 'hog free ' + id) : link('sperren', 'hog lock ' + id), unavailable = locked ? 'sperren (bereits gesperrt)' : 'freigeben (bereits frei)'; return '-> _' + entry.title + '_ · _[ID: ' + id + ']_ · Status: _' + (locked ? 'GESPERRT' : 'FREI') + '_ · ' + action + ' · ' + unavailable; }
  function help(user) {
    var entries, commands;
    if (needsModerator(user)) { return null; }
    entries = games();
    commands = ['HOG-Verwaltung:', '', '-> /hog _[öffnet die gruppierte Verwaltung]_', '-> /update _[AppManager · Aktualisierung anfordern]_', '', 'Direktaktion für Spiele:', '-> /hog lock _<Spielname oder ID>_', '-> /hog free _<Spielname oder ID>_', '-> ' + link('/hog locked', 'hog locked'), '', 'Spiele – Status und Direktaktion:', ''];
    commands = commands.concat(entries.map(gameLine));
    tell(user, commands.join('°#°')); return entries.map(function (entry) { return entry.title; });
  }
  function command(user, params) {
    var match, entry, current, next, lock;
    if (needsModerator(user)) { return null; }
    if (!String(params || '').replace(/\s/g, '')) { return help(user); }
    if (/^\s*locked\s*$/i.test(String(params || ''))) { return locked(user); }
    match = /^\s*(lock|free)\s+(.+?)\s*$/i.exec(String(params || ''));
    if (!match) { tell(user, 'Syntax: /hog lock <Spielname oder ID> oder /hog free <Spielname oder ID>'); return null; }
    entry = game(match[2]); if (!entry) { tell(user, 'Dieses Spiel wurde nicht gefunden.'); return null; }
    current = ids(); lock = match[1].toLowerCase() === 'lock'; next = lock ? current.concat(current.indexOf(entry.id) === -1 ? [entry.id] : []) : current.filter(function (id) { return id !== entry.id; });
    save(next); if (changedListener) { changedListener(entry, lock); } tell(user, lock ? entry.title + ' ist jetzt gesperrt.' : entry.title + ' ist wieder freigegeben.'); return { gameId: entry.id, locked: lock };
  }
  function set(user, gameId, lock) {
    var entry, current, next, wasLocked;
    if (needsModerator(user)) { return null; }
    entry = game(gameId); if (!entry) { return { error: 'Dieses Spiel wurde nicht gefunden.' }; }
    current = ids(); wasLocked = current.indexOf(entry.id) !== -1; next = lock ? current.concat(wasLocked ? [] : [entry.id]) : current.filter(function (id) { return id !== entry.id; });
    if (wasLocked !== lock) { save(next); if (changedListener) { changedListener(entry, lock); } }
    return { gameId: entry.id, title: entry.title, locked: lock };
  }
  return { isLocked: function (gameId) { return ids().indexOf(String(gameId)) !== -1; }, deny: denied, command: command, locked: locked, overview: overview, set: set, help: help, setChangedListener: function (listener) { changedListener = typeof listener === 'function' ? listener : null; } };
};
