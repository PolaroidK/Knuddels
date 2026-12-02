// Dokumentierte Sitzungs-/Close-Semantik für Backendtests mit kleinen API-Fakes.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = path.resolve(__dirname, '../../src/backend');
const fixtures = new WeakMap();

function installViews(context) {
  const users = new WeakMap(), contents = new WeakMap(); let serial = 0;
  context.HOG.ui ||= {};
  context.AppViewMode ||= { Popup: 'popup', Overlay: 'overlay', Headerbar: 'headerbar' };
  context.ClientType ||= { Android: 'android', IOS: 'ios', Browser: 'browser' };
  function decorateContent(content, mode) {
    if (!content || contents.has(content)) { return content; }
    const listeners = []; contents.set(content, { mode, listeners });
    if (!content.getLoadConfiguration) {
      const loading = { enabled: true, setEnabled(value) { this.enabled = value; } };
      content.getLoadConfiguration = () => loading;
    }
    Object.defineProperty(content, 'addCloseListener', { value: (fn) => listeners.push(fn), configurable: true });
    return content;
  }
  let api; const initialApi = context.AppContent;
  Object.defineProperty(context, 'AppContent', { configurable: true, get: () => api, set(value) {
    api = value;
    for (const [method, mode] of [['popupContent', 'Popup'], ['overlayContent', 'Overlay'], ['headerbarContent', 'Headerbar']]) {
      if (value[method]) { const make = value[method]; value[method] = (...args) => decorateContent(make(...args), context.AppViewMode[mode]); }
    }
  } });
  context.AppContent = initialApi || {
    popupContent: (file, width, height) => ({ file, width, height, setResponsive(value) { this.responsive = value; } }),
    overlayContent: (file, width, height) => ({ file, width, height, setResponsive(value) { this.responsive = value; } })
  };
  for (const file of ['core/HogViewSessions.js', 'ui/HogGamePopup.js']) { vm.runInNewContext(fs.readFileSync(path.join(source, file), 'utf8'), context, { filename: file }); }
  function attach(user) {
    if (users.has(user)) { return; }
    const active = {}, external = {}; let originalGet = user.getAppContentSession, delegate = user.sendAppContent || (() => ({}));
    const readExternal = (mode) => originalGet ? originalGet(mode) : null;
    users.set(user, { active, external, readExternal, getDelegate: () => delegate, setDelegate: (value) => { delegate = value; } });
    user.canShowAppViewMode ||= (() => true); user.canSendAppContent ||= (() => true); user.getClientType ||= (() => context.ClientType.Browser);
    Object.defineProperty(user, 'getAppContentSession', { configurable: true,
      get: () => (mode) => { const raw = readExternal(mode); if (Object.hasOwn(active, mode) && external[mode] === raw) { return active[mode]; } delete active[mode]; return raw; },
      set: (value) => { originalGet = value; Object.keys(active).forEach((mode) => { delete active[mode]; }); }
    });
    Object.defineProperty(user, 'sendAppContent', { configurable: true, get: () => (content) => {
      const state = contents.get(content); if (!state) { throw new Error('Test-AppContent ohne dokumentierten Modus'); }
      const old = user.getAppContentSession(state.mode), session = delegate(content); if (!session) { return null; }
      const remove = session.remove;
      session.getUser ||= (() => user); session.getAppViewMode ||= (() => state.mode); session.getAppContent ||= (() => content); session.sendEvent ||= (() => {});
      const opened = new Date(++serial); session.getOpenTimestamp ||= (() => opened);
      session.remove = () => { if (active[state.mode] === session) { active[state.mode] = null; } if (remove) { remove(); } state.listeners.forEach((fn) => fn(user, content, false)); };
      active[state.mode] = session; external[state.mode] = readExternal(state.mode);
      const oldContent = old && old.getAppContent && contents.get(old.getAppContent());
      if (oldContent) { oldContent.listeners.forEach((fn) => fn(user, old.getAppContent(), true)); }
      return session;
    }, set: (value) => { delegate = value; } });
  }
  function bind(user, session, owner, mode = context.AppViewMode.Overlay) {
    attach(user); const state = users.get(user), delegate = state.getDelegate();
    state.active[mode] = null;
    state.external[mode] = state.readExternal(mode);
    // Der bestehende Fake bleibt genau dieselbe Sitzung samt Nachrichtenablage.
    state.setDelegate(() => session);
    try { return context.HOG.core.viewSessions.open(user, { owner, mode, create: () => decorateContent({ setResponsive() {} }, mode) }); }
    finally { state.setDelegate(delegate); }
  }
  const fixture = { attach, bind, clear(user, mode) { attach(user); users.get(user).active[mode] = null; } };
  fixtures.set(context, fixture); return fixture;
}
function openConfiguredPopup(file, factoryName, playerCount = 2) {
  let content;
  const context = { HOG: { version: '1.0', core: { htmlFile: (name, data) => ({ name, data }), getChannelColours: () => ({}) }, ui: {} } };
  const fixture = installViews(context), user = { getUserId: () => 1, getNick: () => 'Prüfung', sendAppContent: (view) => { content = view; return {}; } };
  fixture.attach(user);
  vm.runInNewContext(fs.readFileSync(path.join(source, file), 'utf8'), context, { filename: file });
  context.HOG.ui[factoryName]().openGameForUser(user, { matchId: 'prüfpartie', playerCount });
  return content;
}
function lobbySession(context, user, gameId, session) { return fixtures.get(context).bind(user, session, 'lobby:' + gameId); }
module.exports = { installViews, openConfiguredPopup, lobbySession };
