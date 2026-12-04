// Hält die Channel-Verbindung über die dauerhaft geladene Headerbar aktiv.
(function(window) {
  if (window.OnlyMenHeaderKeepalive) { return; }
  var INTERVAL = 60000, MAX_REPLY_AGE = 15000;
  var running = false, sequence = 0, pending = null, requestTimer = null, replyTimer = null;

  function clearRequestTimer() {
    if (requestTimer !== null) { window.clearTimeout(requestTimer); requestTimer = null; }
  }
  function clearReplyTimer() {
    if (replyTimer !== null) { window.clearTimeout(replyTimer); replyTimer = null; }
  }
  function schedule(delay) {
    clearRequestTimer();
    if (!running) { return; }
    requestTimer = window.setTimeout(function() {
      requestTimer = null;
      request();
    }, delay);
  }
  function stop() {
    running = false;
    pending = null;
    clearRequestTimer();
    clearReplyTimer();
  }
  function expire(requestId) {
    if (!pending || pending.requestId !== requestId) { return; }
    pending = null;
    replyTimer = null;
    schedule(INTERVAL);
  }
  function request() {
    var requestId;
    if (!running || pending) { return; }
    requestId = 'onlymen-header-' + (++sequence);
    pending = { requestId: requestId, requestedAt: new Date().getTime() };
    replyTimer = window.setTimeout(function() { expire(requestId); }, MAX_REPLY_AGE);
    try {
      Client.sendEvent('onlymen:channel:keepalive', { requestId: requestId });
    } catch (error) {
      pending = null;
      clearReplyTimer();
      schedule(INTERVAL);
    }
  }
  function receive(event) {
    var data = event && event.data, receivedAt, age;
    if (!running || !pending || !data || data.requestId !== pending.requestId) { return; }
    receivedAt = new Date().getTime();
    age = receivedAt - pending.requestedAt;
    pending = null;
    clearReplyTimer();
    if (age < 0 || age > MAX_REPLY_AGE) { schedule(INTERVAL); return; }
    if (data.present === false) { stop(); return; }
    if (data.present !== true) { schedule(INTERVAL); return; }
    try {
      if (window.Client && typeof Client.executeSlashCommand === 'function') { Client.executeSlashCommand('/confirm'); }
    } catch (error) {}
    schedule(INTERVAL);
  }
  function start() {
    if (running) { return; }
    running = true;
    request();
  }

  window.OnlyMenHeaderKeepalive = { start: start, stop: stop };
  Client.addEventListener('onlymen:channel:presence', receive);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', start);
  start();
}(window));
