// Ordnet Antworten einer konkreten Aktion zu; Listenupdates bestätigen keine Eingabe.
(function () {
  var config = window.Client && Client.pageData && Client.pageData.lobby || {}, prefix = config.eventPrefix || '';
  var listeners = [], statusListeners = [], pending = null, sequence = 0, timer;
  function status(message, error) { if (error && window.HogLobbySounds) { window.HogLobbySounds.error(); } statusListeners.forEach(function (listener) { listener({ busy: !!pending, action: pending && pending.action, message: message || '', error: !!error }); }); }
  function send(action, data) {
    try { return !!(prefix && window.HogClientTransport && HogClientTransport.send(prefix + action, data || {})); }
    catch (error) { return false; }
  }
  function request(action, data) {
    var mutation = /^(create|invite|join|cancel)$/.test(action), payload = data || {};
    if (mutation) {
      if (pending) { return false; }
      pending = { action: action, id: 'lobby-' + (++sequence) };
      payload.requestId = pending.id;
      status(action === 'join' ? 'Beitritt wird bestätigt …' : action === 'cancel' ? 'Spiel wird geschlossen …' : 'Spiel wird eröffnet …');
    }
    if (!send(action, payload)) {
      if (mutation) { pending = null; }
      status('Die Anfrage konnte nicht gesendet werden. Deine Eingaben bleiben erhalten. Bitte erneut versuchen.', true);
      return false;
    }
    if (mutation && pending) {
      timer = setTimeout(function () {
        pending = null;
        status('Noch keine Bestätigung erhalten. Prüfe vor einem neuen Versuch den Stand unter „Offene Lobbys“.', true);
      }, 20000);
    }
    return true;
  }
  function listen() {
    if (!prefix || !window.HogClientTransport) { return; }
    HogClientTransport.listen(prefix + 'state', function (data) { if (window.HogLobbySounds) { window.HogLobbySounds.observe(data); } listeners.forEach(function (listener) { listener(data || {}); }); });
    HogClientTransport.listen(prefix + 'result', function (data) {
      if (!pending || !data || data.requestId !== pending.id) { return; }
      clearTimeout(timer); pending = null;
      status(data.message || '', data.ok === false);
    });
  }
  window.HogLobbyTransport = { request: request, onState: function (listener) { listeners.push(listener); }, onStatus: function (listener) { statusListeners.push(listener); }, start: function () { listen(); request('list'); } };
}());
