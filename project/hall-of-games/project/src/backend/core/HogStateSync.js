// Hält den letzten versendbaren Stand für die Wiederaufnahme genau einer Person vor.
(function () {
  var entries = {}, serial = 0, epoch = String(Date.now()), MAX_ENTRIES = 512, TTL = 1800000;
  function key(playerId, type) { return String(playerId) + '|' + type; }
  function prune() {
    var now = Date.now(), keys;
    Object.keys(entries).forEach(function (name) { if (now - entries[name].touched > TTL) { delete entries[name]; } });
    keys = Object.keys(entries).sort(function (left, right) { return entries[left].touched - entries[right].touched; });
    while (keys.length >= MAX_ENTRIES) { delete entries[keys.shift()]; }
  }
  function envelope(entry, recovery, force) {
    var data = JSON.parse(entry.serialized);
    data._hogSync = { revision: entry.revision, recovery: !!recovery, force: !!force };
    return data;
  }
  function remember(playerId, type, data, sessions) {
    var name = key(playerId, type), serialized = JSON.stringify(data), previous = entries[name], entry;
    prune();
    entry = { serialized: serialized, revision: previous && previous.serialized === serialized ? previous.revision : epoch + '-' + (++serial), subscribed: !!(previous && previous.subscribed), touched: Date.now(), sessions: sessions };
    entries[name] = entry;
    return entry.subscribed ? envelope(entry, false, false) : data;
  }
  function recover(user, request, session) {
    var type = request && request.type, entry, data;
    if (!session || !session.sendEvent || !user || !user.getUserId || typeof type !== 'string' || !/^hog:[a-z0-9-]+:state$/.test(type)) { return false; }
    entry = entries[key(user.getUserId(), type)];
    if (!entry || Date.now() - entry.touched > TTL) { return false; }
    data = JSON.parse(entry.serialized);
    if (HOG.core.viewSessions && !HOG.core.viewSessions.acceptsState(user, type, session, data.id || data.gameId)) { return false; }
    entry.subscribed = true; entry.touched = Date.now();
    if (entry.sessions && data.phase !== 'finished') { entry.sessions[String(user.getUserId())] = session; }
    if (request.revision === entry.revision && !request.force) { return true; }
    data = envelope(entry, true, request.force);
    // Die ursprüngliche Projektion bleibt unter 9.000, der kleine Transportkopf unter 9.500 Zeichen.
    if (JSON.stringify(data).length > 9500) { return false; }
    try { session.sendEvent(type, data); return true; } catch (error) { return false; }
  }
  function forget(playerId) { var prefix = String(playerId) + '|'; Object.keys(entries).forEach(function (name) { if (name.indexOf(prefix) === 0) { delete entries[name]; } }); }
  HOG.core.stateSync = { remember: remember, recover: recover, forget: forget };
}());
