// Ordnet schreibende Aktionen ihrer Serverantwort zu, ohne Entwürfe vorschnell freizugeben.
(function(window, document) {
  var pending = null, sequence = 0;
  function status() { if (window.OnlyMenAdministrationDrafts.status) { window.OnlyMenAdministrationDrafts.status(); } }
  function report(text) { var notice = document.getElementById('adminNotice'); notice.textContent = text; notice.setAttribute('data-error', 'true'); }
  function finish(data) {
    if (!pending || !data || data.requestId !== pending.id) { return; }
    window.clearTimeout(pending.timer); pending = null;
    window.OnlyMenMessageEditor.release(document);
    Array.prototype.forEach.call(document.querySelectorAll('[data-request-pending]'), function(control) { control.disabled = false; control.removeAttribute('data-request-pending'); }); status();
  }
  Client.addEventListener('administrationRequestCompleted', function(event) { finish(event.data); });
  window.OnlyMenAdministrationRequests = {
    pending: function() { return !!pending; },
    matches: function(data) { return data && data.requestId ? !!pending && data.requestId === pending.id : !pending; },
    send: function(type, data) {
      if (/^refresh/.test(type)) { Client.sendEvent(type, data || {}); return true; }
      if (pending) { report('Eine Anfrage wartet noch auf ihre Serverbestätigung. Dein Entwurf bleibt erhalten.'); return false; }
      var payload = {}, id = 'om-' + Date.now() + '-' + (++sequence);
      Object.keys(data || {}).forEach(function(key) { payload[key] = data[key]; }); payload.requestId = id;
      pending = { id: id, timer: window.setTimeout(function() { if (pending && pending.id === id) { report('Noch keine Serverbestätigung. Dein Entwurf bleibt erhalten. Die Anfrage kann noch verarbeitet werden; bitte warte oder schließe die Verwaltung bewusst.'); status(); } }, 20000) };
      status();
      try { Client.sendEvent(type, payload); }
      catch (error) { window.clearTimeout(pending.timer); pending = null; window.OnlyMenMessageEditor.release(document); report('Die Anfrage konnte nicht gesendet werden. Dein Entwurf bleibt erhalten.'); status(); return false; }
      return true;
    }
  };
})(window, document);
