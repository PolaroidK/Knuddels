// Begrüßt neu beigetretene Spieler mit einer tageszeitabhängigen Channel-Nachricht.
HOG.core.createChannelGreeting = function (clock, random, storage) {
  var KEY = 'hog:channel-greeting-templates', messages = {
    night: ['Schöne Nacht, {nick}! 🌙 Willkommen in der Hall of Games.', 'Gute Nacht, {nick}! ✨ Viel Spaß bei deiner späten Runde in der Hall of Games.', 'Die Nacht gehört dir, {nick}! 🌌 Die Hall of Games ist für dich geöffnet.', 'Gute Nacht, {nick}! 🎮 Such dir ein Spiel aus und leg los.', '{nick}, willkommen zur Nachtschicht in der Hall of Games! 🕹️'],
    morning: ['Guten Morgen, {nick}! ☀️ Starte entspannt in der Hall of Games.', 'Moin {nick}! 🎮 Starte mit einer starken Runde in der Hall of Games.', 'Guten Morgen, {nick}! 🌤️ Dein nächstes Spiel wartet schon.', 'Guten Morgen, {nick}! 🕹️ Zeit für eine frische Runde in der Hall of Games.', 'Einen spielstarken Morgen, {nick}! ✨ Willkommen in deiner Spiele-Welt.'],
    day: ['Guten Tag, {nick}! 🎮 Willkommen in deiner Hall of Games.', 'Einen schönen Tag, {nick}! ✨ Such dir dein nächstes Spiel aus.', 'Mahlzeit, {nick}! 🕹️ Bereit für eine Runde in der Hall of Games?', 'Einen guten Tag, {nick}! 🌟 Deine Spiele-Welt ist für dich geöffnet.', 'Guten Tag, {nick}! 🏆 Viel Spaß und gute Partien in der Hall of Games.'],
    evening: ['Guten Abend, {nick}! 🌙 Mach es dir in der Hall of Games gemütlich.', 'Guten Abend, {nick}! 🎮 Der Abend ist perfekt für eine starke Partie.', 'Einen schönen Abend, {nick}! ✨ Deine Spiele-Welt wartet auf dich.', 'Guten Abend, {nick}! 🕹️ Wähle ein Spiel und leg los.', 'Einen erfolgreichen Abend, {nick}! 🏆 Viel Erfolg in der Hall of Games.']
  };
  function persistence() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function copy(source) { var result = {}; Object.keys(messages).forEach(function (key) { result[key] = source[key].slice(); }); return result; }
  function valid(value) { return value && Object.keys(messages).every(function (key) { return Array.isArray(value[key]) && value[key].length >= 1 && value[key].length <= 12 && value[key].every(function (text) { return typeof text === 'string' && text.length >= 12 && text.length <= 260 && text.indexOf('{nick}') >= 0; }); }); }
  function templates() {
    var value = persistence(), stored, parsed;
    if (!value || !value.getString) { return copy(messages); }
    stored = value.getString(KEY, ''); try { parsed = JSON.parse(stored); } catch (error) { parsed = null; }
    return valid(parsed) ? copy(parsed) : copy(messages);
  }
  function saveTemplates(next) { var value = persistence(); if (!valid(next)) { return { error: 'Für jede Tageszeit werden ein bis zwölf Texte mit {nick} benötigt.' }; } if (!value || !value.setString) { return { error: 'Die Begrüßungstexte konnten nicht gespeichert werden.' }; } value.setString(KEY, JSON.stringify(next)); return { templates: templates() }; }
  function period(hour) { if (hour < 5) { return 'night'; } if (hour < 11) { return 'morning'; } return hour < 18 ? 'day' : 'evening'; }
  function currentHour() { var value = clock ? clock() : new Date(); return value && value.getHours ? Number(value.getHours()) : new Date().getHours(); }
  function pick(list) { return (random ? HOG.core.createRandom(random) : HOG.core.random).pick(list); }
  function text(user) { var nick = user && user.getNick ? String(user.getNick()) : '', profile = user && user.getProfileLink ? String(user.getProfileLink()) : nick, message; if (!nick || !profile) { return ''; } message = pick(templates()[period(currentHour())]).replace('{nick}', profile); return message; }
  return { announce: function (user) { var bot = KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null, message = text(user); if (!bot || !bot.sendPublicMessage || !message) { return false; } bot.sendPublicMessage(message); return true; }, periodForHour: period, textFor: text, templates: templates, saveTemplates: saveTemplates };
};
