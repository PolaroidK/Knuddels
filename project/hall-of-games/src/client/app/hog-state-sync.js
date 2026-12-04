// Ergänzt den gemeinsamen Transport um Wiederaufnahme, ohne Spielaktionen zu wiederholen.
(function () {
  var transport = window.HogClientTransport, originalScope = transport && transport.scope;
  if (!originalScope) { return; }
  function signature(data) { var value = JSON.parse(JSON.stringify(data)); delete value.notice; delete value.restore; return JSON.stringify(value); }
  function older(next, previous) { var left = String(next).split('-'), right = String(previous).split('-'); return previous && left[0] === right[0] && Number(left[1]) < Number(right[1]); }
  transport.scope = function (prefix) {
    var wire = originalScope(prefix), send = wire.send, listen = wire.listen, timer = null, revision = null, lastState = '', pending = false, connected = false, finished = false;
    function visible() { return !document.hidden; }
    function schedule(delay) { if (timer !== null) { window.clearTimeout(timer); } if (connected && !finished) { timer = window.setTimeout(check, delay); } }
    function check() {
      timer = null;
      if (connected && !finished && visible()) {
        try { transport.send('hog:state-sync', { type: prefix + ':state', revision: revision, force: pending }); } catch (error) { /* Der nächste Versuch fragt nur den Zustand ab. */ }
      }
      schedule(5000);
    }
    function resume() { if (connected && !finished && visible()) { schedule(0); } }
    wire.send = function (action, data) {
      var sent;
      if (action === 'connect') { connected = true; finished = false; }
      try { sent = send(action, data); } catch (error) { sent = false; }
      if (action !== 'connect' && action !== 'ping' && action !== 'replay' && action !== 'lobby') { pending = true; }
      if (action !== 'ping') { schedule(pending ? 1500 : 5000); }
      return sent;
    };
    wire.listen = function (action, callback) {
      return listen(action, function (data) {
        var meta, same, wasPending;
        if (action === 'error') { pending = false; }
        if (action === 'state') {
          meta = data._hogSync;
          if (meta) { if (older(meta.revision, revision)) { return; } revision = meta.revision; data = JSON.parse(JSON.stringify(data)); delete data._hogSync; }
          same = signature(data) === lastState; wasPending = pending; pending = false;
          finished = data.phase === 'finished' || !!data.resigned;
          if (timer !== null) { window.clearTimeout(timer); timer = null; }
          schedule(5000);
          // Unveränderte Prüfantworten erhalten Eingaben und laufende Animationen.
          if (meta && meta.recovery && same && !wasPending && !meta.force) { return; }
          lastState = signature(data);
        }
        callback(data);
      });
    };
    if (window.addEventListener) { window.addEventListener('online', resume); window.addEventListener('pageshow', resume); window.addEventListener('pagehide', function () { if (timer !== null) { window.clearTimeout(timer); timer = null; } }); }
    if (document.addEventListener) { document.addEventListener('visibilitychange', resume); }
    if (window.Client && typeof Client.addConnectionTypeChangeListener === 'function') { Client.addConnectionTypeChangeListener(resume); }
    return wire;
  };
}());
