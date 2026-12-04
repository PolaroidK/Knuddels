// Stummschaltbare Wiedergabe derselben Katalogdateien mit begrenzter Ereignisdeduplizierung.
(function () {
  var catalog = window.HogSoundCatalog || {}, source = document.currentScript && document.currentScript.src;
  var used = {}, recent = {}, keys = [], listeners = [], override = null, generation = 0, storageKey = 'hog.sound.events.v1';
  try { keys = JSON.parse(window.sessionStorage.getItem(storageKey) || '[]'); } catch (error) { keys = []; }
  if (!Array.isArray(keys)) { keys = []; }
  keys = keys.filter(function (key) { return typeof key === 'string'; }).slice(-128);
  function enabled() {
    var data = window.Client && Client.pageData || {}, settings = data.lobby && data.lobby.settings;
    if (override !== null) { return override; }
    return typeof data.sound === 'boolean' ? data.sound : !!(settings && settings.sound);
  }
  function url(name) {
    var path;
    if (!Object.prototype.hasOwnProperty.call(catalog, name)) { return ''; }
    path = '../assets/audio/' + catalog[name];
    if (window.HogAssetUrl) { path = window.HogAssetUrl(path); }
    return source && window.URL ? new window.URL(path, source).href : path;
  }
  function remember(key) {
    if (!key) { return; }
    keys.push(key); keys = keys.slice(-128);
    try { window.sessionStorage.setItem(storageKey, JSON.stringify(keys)); } catch (error) { /* Eingeschränkte WebViews nutzen nur den Arbeitsspeicher. */ }
  }
  function preload(names) {
    if (!enabled() || typeof window.Audio !== 'function') { return; }
    (names || []).forEach(function (name) {
      var path = url(name), audio;
      if (!path || used[path]) { return; }
      try { audio = new window.Audio(path); audio.preload = 'auto'; used[path] = audio; }
      catch (error) { /* Audio darf keine Spielaktion blockieren. */ }
    });
  }
  function play(name, options) {
    var settings = options || {}, path = url(name), key = settings.key ? name + ':' + settings.key : '', time = Date.now(), audio, result, request = generation;
    if (!path || !enabled() || document.hidden || key && keys.indexOf(key) >= 0) { return false; }
    if (recent[name] !== undefined && time - recent[name] < 150) { return false; }
    try {
      preload([name]); audio = used[path]; if (!audio) { return false; }
      audio.currentTime = 0; result = audio.play();
      if (result && result.then) { result.then(function () { if (request !== generation || !enabled()) { audio.pause(); } }).catch(function () {}); }
      recent[name] = time; remember(key); return true;
    } catch (error) { return false; }
  }
  function release() {
    Object.keys(used).forEach(function (path) {
      var audio = used[path];
      try { audio.pause(); audio.currentTime = 0; if (audio.removeAttribute) { audio.removeAttribute('src'); } if (audio.load) { audio.load(); } } catch (error) {}
    });
    used = {};
  }
  function setEnabled(value) {
    var data = window.Client && Client.pageData;
    override = typeof value === 'boolean' ? value : null;
    if (data && override !== null) { data.sound = override; if (data.lobby && data.lobby.settings) { data.lobby.settings.sound = override; } }
    if (!enabled()) { generation += 1; release(); }
    listeners.slice().forEach(function (listener) { listener(enabled()); });
  }
  if (window.HogClientTransport) { HogClientTransport.listen('hog:sound:settings', function (data) { if (data && typeof data.enabled === 'boolean') { setEnabled(data.enabled); } }); }
  if (window.addEventListener) { window.addEventListener('pagehide', release); }
  window.HogSound = {
    play: play, preload: preload, url: url, enabled: enabled, release: release, setEnabled: setEnabled,
    cue: function (name, options) {
      var allowed = enabled(), request = generation, called = false;
      if (allowed) { preload([name]); }
      return function () { if (called) { return false; } called = true; return allowed && request === generation ? play(name, options) : false; };
    },
    generation: function () { return generation; },
    onEnabledChange: function (listener) { listeners.push(listener); return function () { listeners = listeners.filter(function (entry) { return entry !== listener; }); }; }
  };
}());
