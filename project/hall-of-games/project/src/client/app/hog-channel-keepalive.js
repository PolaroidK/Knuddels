// Ein Kanal-Timer im dauerhaften Spielekopf, unabhängig vom geöffneten Spiel.
(function () {
  if (window.HogChannelKeepAlive) { return; }
  var INTERVAL = 60000, MAX_REPLY_AGE = 15000;
  var timer = null, running = false, sequence = 0, pending = null, lastAttempt = null;

  function stop() {
    running = false; pending = null;
    if (timer !== null) { window.clearTimeout(timer); timer = null; }
  }
  function schedule(delay) {
    if (timer !== null) { window.clearTimeout(timer); }
    timer = window.setTimeout(function () {
      timer = null;
      if (!running) { return; }
      schedule(INTERVAL); request();
    }, delay);
  }
  function request() {
    var transport = window.HogClientTransport;
    if (!running || !transport) { return; }
    pending = { requestId: 'header-' + (++sequence), time: Date.now() };
    try {
      if (!transport.send('hog:channel:keepalive', { requestId: pending.requestId })) { pending = null; }
    } catch (error) { pending = null; }
  }
  function confirmed(data) {
    var now = Date.now(), age;
    if (!running || !pending || !data || data.requestId !== pending.requestId) { return; }
    age = now - pending.time; pending = null;
    if (age < 0 || age > MAX_REPLY_AGE) { return; }
    if (data.present === false) { stop(); return; }
    if (data.present !== true || !window.Client || typeof Client.executeSlashCommand !== 'function') { return; }
    if (lastAttempt !== null && now - lastAttempt >= 0 && now - lastAttempt < INTERVAL) { schedule(INTERVAL - (now - lastAttempt)); return; }
    lastAttempt = now;
    // Der Nutzer hat diesen Workaround ausdrücklich bestätigt; die API liefert kein Ausführungs-ACK.
    try { Client.executeSlashCommand('/confirm'); } catch (error) {}
    schedule(INTERVAL);
  }
  function start() {
    if (running) { return; }
    running = true;
    schedule(INTERVAL);
    request();
  }
  window.HogChannelKeepAlive = { start: start, stop: stop };
  if (window.HogClientTransport) { HogClientTransport.listen('hog:channel:presence', confirmed); }
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', start);
  start();
}());
