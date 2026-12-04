// Gemeinsamer Versandvertrag für unabhängig gespeicherte öffentliche Nachrichtenreihen.
HOG.core.createScheduledChannelMessages = function (options, storage, platform, clock, random, scheduler) {
  var timer = null;
  function server() { return platform || (typeof KnuddelsServer !== 'undefined' ? KnuddelsServer : null); }
  function persistence() { var value = server(); return storage || (value && value.getPersistence ? value.getPersistence() : null); }
  function now() { return clock ? Number(clock()) : Date.now(); }
  function clean(text) { return String(text || '').replace(/\r?\n/g, ' ').replace(/^\s+|\s+$/g, ''); }
  function normalize(value) {
    var content;
    if (!value || typeof value.enabled !== 'boolean' || [15, 30, 60, 90, 120, 180].indexOf(Number(value.intervalMinutes)) < 0) { return null; }
    if (options.content) { content = options.content.normalize(value); }
    else if (Array.isArray(value.templates) && value.templates.length >= 1 && value.templates.length <= 12 && value.templates.every(function (text) { return typeof text === 'string' && clean(text).length >= 12 && clean(text).length <= 260; })) { content = { templates: value.templates.map(clean) }; }
    if (!content) { return null; }
    content.enabled = value.enabled; content.intervalMinutes = Number(value.intervalMinutes); return content;
  }
  function settings() { var value = persistence(), parsed; if (value && value.getString) { try { parsed = JSON.parse(value.getString(options.key, '')); } catch (error) { parsed = null; } } return normalize(parsed) || normalize(options.defaults); }
  function lastSentAt() { var value = persistence(), parsed; if (!value || !value.getString) { return 0; } parsed = Number(value.getString(options.lastKey, '0')); return isFinite(parsed) && parsed > 0 ? parsed : 0; }
  function setLastSentAt(value) { var data = persistence(); if (data && data.setString) { data.setString(options.lastKey, String(value)); } }
  function hasUsers() { var value = server(), channel, users; try { channel = value && value.getChannel && value.getChannel(); users = channel && channel.getOnlineUsers && channel.getOnlineUsers(UserType.Human); return Array.isArray(users) && users.length > 0; } catch (error) { return false; } }
  function publish() {
    var value = settings(), bot = server() && server().getDefaultBotUser && server().getDefaultBotUser(), text, source;
    if (!value.enabled) { return { error: options.inactive }; }
    if (!hasUsers()) { return { error: 'Im Channel ist gerade niemand online.' }; }
    if (!bot || !bot.sendPublicMessage) { return { error: 'Der Channel-Bot ist gerade nicht verfügbar.' }; }
    source = random ? HOG.core.createRandom(random) : HOG.core.random;
    text = HOG.core.linkChannelCommands(options.content ? options.content.pick(value, source) : source.pick(value.templates));
    if (text.length > 9000) { return { error: 'Der Nachrichtentext ist nach dem Einfügen der Befehle zu lang.' }; }
    bot.sendPublicMessage(text); setLastSentAt(now()); return { message: options.sent };
  }
  function tick() { var value = settings(); if (!value.enabled || now() - lastSentAt() < value.intervalMinutes * 60000) { return false; } return !publish().error; }
  function save(next) {
    var current = settings(), value = persistence(), cleaned = normalize(next);
    if (!cleaned) { return { error: options.validationError || 'Bitte wähle 15, 30, 60, 90, 120 oder 180 Minuten und hinterlege ein bis zwölf Texte mit jeweils 12 bis 260 Zeichen.' }; }
    if (!value || !value.setString) { return { error: options.title + ': Einstellungen konnten nicht gespeichert werden.' }; }
    value.setString(options.key, JSON.stringify(cleaned));
    if (cleaned.enabled && !current.enabled) { setLastSentAt(now()); }
    return { settings: settings(), message: cleaned.enabled ? options.title + ' gespeichert. Die erste automatische Meldung folgt nach dem gewählten Intervall.' : options.disabled };
  }
  function install() { var timers = scheduler || (typeof setInterval === 'function' ? { setInterval: setInterval, clearInterval: clearInterval } : null); if (!timer && timers && timers.setInterval) { timer = { id: timers.setInterval(tick, 60000), timers: timers }; } }
  function uninstall() { if (timer && timer.timers && timer.timers.clearInterval) { timer.timers.clearInterval(timer.id); } timer = null; }
  return { settings: settings, save: save, sendNow: publish, tick: tick, install: install, uninstall: uninstall, status: function () { var value = settings(), last = lastSentAt(); value.lastSentAt = last; value.nextAt = value.enabled ? last + value.intervalMinutes * 60000 : 0; return value; } };
};
