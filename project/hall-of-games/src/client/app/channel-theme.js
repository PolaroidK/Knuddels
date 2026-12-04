(function () {
  var appPalette = {
    ground: '#080e14',
    surface: '#111827',
    active: '#1a2235',
    line: '#5f4770',
    ink: '#f5f1ff',
    muted: '#c9c1d8',
    accent: '#9a76b2',
    hover: '#b694ca'
  };
  function hex(value) { return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : ''; }
  function assetUrl(path) { var value = String(path || ''), revision = window.Client && Client.pageData && Client.pageData.assetRevision; if (!revision || /^(?:[a-z]+:|\/\/|#)/i.test(value)) { return value; } return value + (value.indexOf('?') === -1 ? '?' : '&') + 'v=' + revision; }
  function installInvisibleScrollbars() {
    var id = 'hog-invisible-scrollbars';
    if (document.getElementById(id)) { return; }
    var style = document.createElement('style');
    style.id = id;
    style.textContent = '.hog-scrollbars-hidden,.hog-scrollbars-hidden *{-ms-overflow-style:none;scrollbar-width:none}.hog-scrollbars-hidden *::-webkit-scrollbar{display:none;width:0;height:0}';
    document.head.appendChild(style);
    document.documentElement.classList.add('hog-scrollbars-hidden');
  }
  function installClientTransport() {
    var MAX_PAYLOAD = 9000;
    function available() { return window.Client && typeof Client.sendEvent === 'function'; }
    function payload(data) { return data == null ? {} : data; }
    function send(type, data) {
      var value = payload(data), serialized;
      if (!available()) { return false; }
      try { serialized = JSON.stringify(value); } catch (error) { return false; }
      if (!serialized || serialized.length > MAX_PAYLOAD) { return false; }
      Client.sendEvent(type, JSON.parse(serialized)); return true;
    }
    function listen(type, callback) {
      if (!window.Client || typeof Client.addEventListener !== 'function' || typeof callback !== 'function') { return false; }
      Client.addEventListener(type, function (event) { callback(event && event.data != null ? event.data : {}); }); return true;
    }
    function scope(prefix) { return { available: available, send: function (action, data) { return send(prefix + ':' + action, data); }, listen: function (action, callback) { return listen(prefix + ':' + action, callback); } }; }
    window.HogClientTransport = { available: available, send: send, listen: listen, scope: scope, maxPayload: MAX_PAYLOAD };
  }
  function installClientRandom() {
    function next() { return Math.random(); }
    function index(length) { return Math.floor(next() * Math.max(1, Number(length) || 1)); }
    function token() { return next().toString(36).slice(2, 10); }
    window.HogClientRandom = { next: next, index: index, token: token };
  }
  function apply(colours) {
    var channelGround = hex(colours && colours.ground);
    var channelInk = hex(colours && colours.ink);
    if (!channelGround || !channelInk) { return; }
    var root = document.documentElement.style;
    root.setProperty('--channel-source-ground', channelGround);
    root.setProperty('--channel-source-ink', channelInk);
    root.setProperty('--channel-ground', appPalette.ground);
    root.setProperty('--channel-ink', appPalette.ink);
    root.setProperty('--channel-surface', appPalette.surface);
    root.setProperty('--channel-active', appPalette.active);
    root.setProperty('--channel-line', appPalette.line);
    root.setProperty('--channel-muted', appPalette.muted);
    root.setProperty('--channel-accent', appPalette.accent);
    root.setProperty('--channel-accent-hover', appPalette.hover);
    root.setProperty('--channel-danger', '#f08d97');
    root.setProperty('--channel-success', '#8fd4b2');
    root.setProperty('--hog-active', appPalette.hover);
  }
  window.HogChannelTheme = { apply: apply };
  window.HogAssetUrl = assetUrl;
  installClientTransport();
  installClientRandom();
  installInvisibleScrollbars();
  apply(window.Client && Client.pageData ? Client.pageData.colours : null);
}());
