// Verwaltet Themen-Abos, Versand und eine kompakte Historie für den HOG-Newsletter.
HOG.core.createNewsletter = function (settings, storage, access, bot) {
  var INDEX_KEY = 'hog:newsletter-subscribers', HISTORY_KEY = 'hog:newsletter-history', TEMPLATE_KEY = 'hog:newsletter-templates', GAMES_KEY = 'hog:newsletter-known-games', TOPICS = { games: 'Neue Spiele', season: 'Saisons & Wettbewerbe', service: 'Spielzugang & wichtige Änderungen', events: 'Aktionen & Events' }, defaults = { games: { title: 'Neue Spiele in der Hall of Games', text: 'Neu in deiner Hall of Games: {games}.\n\n{details}\n\nÖffne /games, wähle das Spiel im Katalog und probiere es direkt aus. Viel Spaß!' }, season: { title: 'Neu aus der Saison', text: '{message}' }, service: { title: 'Wichtige Neuigkeit aus der Hall of Games', text: '{message}' }, events: { title: 'Aktion in der Hall of Games', text: '{message}' } };
  function persistence() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function users() { return access || (KnuddelsServer.getUserAccess ? KnuddelsServer.getUserAccess() : null); }
  function sender() { return bot || (KnuddelsServer.getDefaultBotUser ? KnuddelsServer.getDefaultBotUser() : null); }
  function read(key, fallback) { var value = persistence(), parsed; if (!value || !value.getString) { return fallback; } try { parsed = JSON.parse(value.getString(key, '')); } catch (error) { parsed = fallback; } return parsed; }
  function write(key, value) { var target = persistence(); if (target && target.setString) { target.setString(key, JSON.stringify(value)); return true; } return false; }
  function index() { var value = read(INDEX_KEY, []); return Array.isArray(value) ? value.filter(function (id, at, all) { return typeof id === 'number' && id > 0 && all.indexOf(id) === at; }).slice(0, 2000) : []; }
  function remember(user) { var ids = index(), id = user && user.getUserId ? Number(user.getUserId()) : 0; if (id && ids.indexOf(id) < 0) { ids.push(id); write(INDEX_KEY, ids); } }
  function history() { var value = read(HISTORY_KEY, []), entries = Array.isArray(value) ? value.filter(function (entry) { return entry && typeof entry.title === 'string' && typeof entry.topic === 'string' && typeof entry.at === 'number'; }).slice(0, 3) : []; if (Array.isArray(value) && entries.length !== value.length) { write(HISTORY_KEY, entries); } return entries; }
  function clean(value, max) { return String(value || '').replace(/[°<>]/g, '').replace(/\r/g, '').replace(/^\s+|\s+$/g, '').slice(0, max); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function templates() {
    var value = read(TEMPLATE_KEY, null);
    if (!value || !Object.keys(TOPICS).every(function (topic) { return value[topic] && typeof value[topic].title === 'string' && typeof value[topic].text === 'string'; })) { return copy(defaults); }
    var result = Object.keys(TOPICS).reduce(function (all, topic) { all[topic] = { title: clean(value[topic].title, 70), text: clean(value[topic].text, 600) }; return all; }, {});
    if (result.games.title === defaults.games.title && result.games.text === 'Entdecke jetzt: {games}.') {
      result.games = copy(defaults.games); write(TEMPLATE_KEY, result);
    }
    return result;
  }
  function receivers(topic) { var userAccess = users(), result = []; index().forEach(function (id) { var user, preference; try { if (userAccess && userAccess.mayAccess && !userAccess.mayAccess(id)) { return; } user = userAccess && userAccess.getUserById ? userAccess.getUserById(id) : null; preference = user && settings.get(user); if (user && preference && preference.newsletterTopics.indexOf(topic) >= 0) { result.push(user); } } catch (error) {} }); return result; }
  function deliver(user, title, text) { var senderUser = sender(); try { if (!senderUser) { return false; } if (user.isOnline && user.isOnline()) { senderUser.sendPrivateMessage('🕹️ _Hall of Games – ' + title + '_°#°' + text, [user]); } else { senderUser.sendPostMessage('Hall of Games: ' + title, text, user); } return true; } catch (error) { return false; } }
  function valid(topic, title, text) { if (!TOPICS[topic]) { return 'Bitte wähle ein Newsletter-Thema.'; } if (title.length < 4) { return 'Der Betreff benötigt mindestens vier Zeichen.'; } if (text.length < 12) { return 'Die Nachricht benötigt mindestens zwölf Zeichen.'; } return ''; }
  function dispatch(topic, title, text) { var error = valid(topic, title, text), delivered = 0, entry; if (error) { return { error: error }; } receivers(topic).forEach(function (user) { if (deliver(user, title, text)) { delivered += 1; } }); entry = { topic: topic, title: title, text: text, at: Date.now(), delivered: delivered }; write(HISTORY_KEY, [entry].concat(history()).slice(0, 3)); return { message: 'Newsletter an ' + delivered + ' Empfänger versendet.', delivered: delivered }; }
  function templateText(text, values) {
    var prepared = text.replace(/\{(games|season|message)\}/g, function (match, key) { return clean(values && values[key], 240) || match; });
    var placeholders = prepared.match(/\{details\}/g) || [], base = prepared.replace(/\{details\}/g, '');
    var limit = Math.max(0, Math.min(360, Math.floor((600 - base.length) / (placeholders.length || 1))));
    var details = clean(values && values.details || 'Entdecke die neuen Spielmöglichkeiten direkt im Katalog.', 360);
    if (details.length > limit) { details = limit > 1 ? details.slice(0, limit - 1).replace(/\s+\S*$/, '') + '…' : ''; }
    return clean(prepared.replace(/\{details\}/g, function () { return details; }), 600);
  }
  function syncGames(entries) {
    var current = (entries || []).map(function (entry) { return { id: String(entry.id), title: clean(entry.title, 70), description: clean(entry.description, 360) }; }).filter(function (entry) { return entry.id && entry.title; });
    var known = read(GAMES_KEY, null), fresh = Array.isArray(known) ? current.filter(function (entry) { return known.indexOf(entry.id) < 0; }) : [];
    write(GAMES_KEY, current.map(function (entry) { return entry.id; }));
    if (!fresh.length) { return null; }
    var details = fresh.map(function (entry) { return HOG.core.playerNews && HOG.core.playerNews.gameDetails(entry.id) || entry.description; }).filter(Boolean).join('\n\n');
    return this.publish('games', { games: fresh.map(function (entry) { return entry.title; }).join(', '), details: details });
  }
  return { topics: function () { return Object.keys(TOPICS).map(function (id) { return { id: id, title: TOPICS[id] }; }); }, subscribe: function (user) { remember(user); }, history: history, templates: templates, saveTemplates: function (next) { var prepared = {}, error; Object.keys(TOPICS).forEach(function (topic) { var item = next && next[topic] || {}, title = clean(item.title, 70), text = clean(item.text, 600); error = error || (!TOPICS[topic] || title.length < 4 || text.length < 4 ? 'Jeder Newsletter-Text benötigt Betreff und Inhalt.' : ''); prepared[topic] = { title: title, text: text }; }); if (error) { return { error: error }; } return write(TEMPLATE_KEY, prepared) ? { templates: templates() } : { error: 'Newsletter-Texte konnten nicht gespeichert werden.' }; }, send: function (data) { return dispatch(data && data.topic, clean(data && data.title, 70), clean(data && data.text, 600)); }, publish: function (topic, values) { var template = templates()[topic]; return template ? dispatch(topic, templateText(template.title, values), templateText(template.text, values)) : { error: 'Newsletter-Thema nicht gefunden.' }; }, syncGames: syncGames };
};
