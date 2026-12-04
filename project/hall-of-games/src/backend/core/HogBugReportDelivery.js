// Liefert Bugmeldungen an einen vom AppManager eingerichteten Desktop-Empfänger.
HOG.core.createBugReportDelivery = function (clock, storage, external, scheduler) {
  var CONFIG_KEY = 'hog:bug-receiver', QUEUE_KEY = 'hog:bug-receiver-queue', MAX_QUEUE = 50, RETRY_MS = 60000, inFlight = false, retryTimer = null, deliveredHandler = null, statusHandler = null, lastError = '';
  function now() { return clock ? clock() : Date.now(); }
  function persistence() { return storage || (KnuddelsServer.getPersistence ? KnuddelsServer.getPersistence() : null); }
  function read(key, fallback) { var value = persistence(), parsed; if (!value || !value.getString) { return fallback; } try { parsed = JSON.parse(value.getString(key, JSON.stringify(fallback))); } catch (error) { parsed = fallback; } return parsed; }
  function write(key, value) { var store = persistence(); if (store && store.setString) { store.setString(key, JSON.stringify(value)); } }
  function defaultConfig() { var value = typeof HOG_BUG_RECEIVER_DEFAULT === 'object' && HOG_BUG_RECEIVER_DEFAULT || {}; return safeUrl(value.url) && safeToken(value.token) ? { url: safeUrl(value.url), token: safeToken(value.token) } : {}; }
  function config() { var fixed = defaultConfig(), value; if (fixed.url && fixed.token) { return fixed; } value = read(CONFIG_KEY, {}); return value && typeof value.url === 'string' && typeof value.token === 'string' ? value : {}; }
  function image(value) { var entry = value && typeof value === 'object' ? value : {}, data = String(entry.data || ''), type = String(entry.type || ''); return /^image\/(jpeg|png|webp)$/.test(type) && /^[A-Za-z0-9+/]+={0,2}$/.test(data) && data.length <= 80000 ? { type: type, data: data } : null; }
  function queue() { var value = read(QUEUE_KEY, []); return Array.isArray(value) ? value.filter(function (entry) { return entry && typeof entry.id === 'string' && typeof entry.text === 'string'; }).slice(0, MAX_QUEUE) : []; }
  function safeUrl(value) { return /^https:\/\/[^\s?#]+(?:\/[^\s?#]*)?$/.test(String(value || '')) ? String(value).replace(/\/$/, '') : ''; }
  function safeToken(value) { return /^[A-Za-z0-9_-]{32,128}$/.test(String(value || '')) ? String(value) : ''; }
  function access() { return external || (KnuddelsServer.getExternalServerAccess ? KnuddelsServer.getExternalServerAccess() : null); }
  function later(callback, delay) { return scheduler && scheduler.setTimeout ? scheduler.setTimeout(callback, delay) : setTimeout(callback, delay); }
  function cancel(timer) { if (scheduler && scheduler.clearTimeout) { scheduler.clearTimeout(timer); } else { clearTimeout(timer); } }
  function retry() { if (retryTimer) { return; } retryTimer = later(function () { retryTimer = null; deliver(); }, RETRY_MS); }
  function notifyStatus() { try { if (statusHandler) { statusHandler(); } } catch (error) {} }
  function failure(response) { var code; try { code = response && response.getResponseCode ? response.getResponseCode() : 0; } catch (error) { code = 0; } lastError = code ? 'Cloud-Bugpostfach antwortet mit HTTP ' + code + '.' : 'Cloud-Bugpostfach ist derzeit nicht erreichbar.'; notifyStatus(); retry(); }
  function delivered(entry) { var entries = queue().filter(function (item) { return item.id !== entry.id; }); write(QUEUE_KEY, entries); try { if (deliveredHandler) { deliveredHandler(entry); } } catch (error) {} }
  function same(left, right) { return left && right && left.nick === right.nick && left.text === right.text && left.at === right.at && String(left.version || '') === String(right.version || ''); }
  function request(settings, value, path, data, success) { try { value.postURL(settings.url + path, { header: { 'X-HOG-Bug-Token': settings.token }, data: data, onSuccess: success, onFailure: function (responseData, response) { inFlight = false; failure(response); } }); } catch (error) { inFlight = false; lastError = 'Cloud-Bugpostfach ist derzeit nicht erreichbar.'; notifyStatus(); retry(); } }
  function reportData(entry) { var data = { id: entry.id, nick: entry.nick, text: entry.text, at: entry.at, version: entry.version }; if (entry.image) { data.imageUpload = entry.id; } return { report: JSON.stringify(data) }; }
  function submit(entry, settings, value) { request(settings, value, '/report', reportData(entry), function () { inFlight = false; lastError = ''; delivered(entry); notifyStatus(); deliver(); }); }
  function upload(entry, settings, value) { var picture = entry.image, data = String(picture.data || ''), total = Math.ceil(data.length / 7000), index = 0; function next() { if (index >= total) { submit(entry, settings, value); return; } request(settings, value, '/image', { id: String(entry.id), index: String(index), total: String(total), type: String(picture.type), chunk: data.slice(index * 7000, (index + 1) * 7000) }, function () { index += 1; next(); }); } if (!total || total > 12) { inFlight = false; lastError = 'Der Bildanhang überschreitet die zulässige Größe.'; notifyStatus(); retry(); return; } next(); }
  function deliver() {
    var entry, settings = config(), value = access();
    if (inFlight || !settings.url || !settings.token) { return false; }
    if (!value || !value.postURL) { lastError = 'Der externe Serverzugriff ist derzeit nicht verfügbar.'; return false; }
    try { if (value.canAccessURL && !value.canAccessURL(settings.url)) { lastError = 'Die Cloud-Adresse ist für diese UserApp nicht freigegeben.'; retry(); return false; } } catch (error) { lastError = 'Die Cloud-Adresse konnte nicht geprüft werden.'; retry(); return false; }
    entry = queue()[0]; if (!entry) { return true; }
    inFlight = true;
    if (entry.image) { upload(entry, settings, value); } else { submit(entry, settings, value); }
    return true;
  }
  return {
    configure: function (data) { var url = safeUrl(data && data.url), token = safeToken(data && data.token); if (!url || !token) { return { error: 'Bitte übernimm Cloud-Adresse und App-Schlüssel aus HOG-Verbindung.txt.' }; } write(CONFIG_KEY, { url: url, token: token }); if (retryTimer) { cancel(retryTimer); retryTimer = null; } deliver(); return { message: 'Cloud-Bugpostfach gespeichert. Ausstehende Meldungen werden automatisch übertragen.' }; },
    enqueue: function (report) { var entries = queue(), value = report || {}, entry = { id: String(value.id || (String(now()) + '-' + HOG.core.random.index(1000000000))), nick: String(value.nick || '').slice(0, 40), text: String(value.text || '').slice(0, 500), at: Number(value.at) || now(), version: String(value.version || '').slice(0, 40) }, picture = image(value.image); if (picture) { entry.image = picture; } if (!entries.some(function (current) { return current.id === entry.id || same(current, entry); })) { entries.push(entry); write(QUEUE_KEY, entries.slice(-MAX_QUEUE)); } deliver(); },
    setDeliveredHandler: function (handler) { deliveredHandler = typeof handler === 'function' ? handler : null; },
    setStatusHandler: function (handler) { statusHandler = typeof handler === 'function' ? handler : null; },
    deliver: deliver,
    status: function () { var settings = config(); return { configured: !!(settings.url && settings.token), endpoint: settings.url || '', queued: queue().length, error: lastError }; },
    start: deliver,
    stop: function () { if (retryTimer) { cancel(retryTimer); retryTimer = null; } }
  };
};
