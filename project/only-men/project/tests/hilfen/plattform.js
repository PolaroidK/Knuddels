// Testhelfer: führt den gebauten Auslieferungsstand mit expliziten Knuddels-Plattformgrenzen aus
// (Persistenz ≤ 102 400 Zeichen je Wert, Ereignisse ≤ 10 000 Zeichen, HTML-Dateien müssen im Stand liegen).
// Zeit läuft über die gemeinsame steuerbare Uhr; Voraussetzung ist npm run build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { areaPaths } = require('../../../../tools/testing/paths.cjs');
const { createClock } = require('../../../../tools/testing/clock.cjs');

const { areaRoot: ROOT, distRoot: DIST } = areaPaths('only-men');
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

function createHarness() {
  assert.ok(fs.existsSync(path.join(DIST, 'main.js')), `Gebauter Stand fehlt: ${DIST} (vorher npm run build).`);
  let targetRelease;
  vm.runInNewContext(fs.readFileSync(path.join(DIST, 'server/core/OnlyMenRelease.js'), 'utf8'), {
    OnlyMenReleaseProbe(value) { targetRelease = clone(value); }
  });
  const missingAppFiles = new Set(), fileChecks = [], cacheInvalidations = [];
  const clock = createClock({ now: 1793185200000 });
  let online = [];
  let context;
  const views = [], events = [], rejectedEvents = [], writes = [], rejectedWrites = [], publicMessages = [], updates = [], changedAppFiles = [];
  function persistence() {
    const values = Object.create(null);
    return {
      values,
      getObject: (key, fallback) => clone(key in values ? values[key] : fallback),
      setObject(key, value) {
        const length = JSON.stringify(value).length;
        if (length > 102400) {
          rejectedWrites.push({ key, length });
          throw new Error('Persistenzgrenze überschritten: ' + key + ', ' + length + ' Zeichen');
        }
        values[key] = clone(value); writes.push({ key, length });
      },
      deleteObject: key => { delete values[key]; },
      getNumber: (key, fallback) => key in values ? values[key] : fallback,
      setNumber: (key, value) => { values[key] = value; },
      deleteNumber: key => { delete values[key]; }
    };
  }
  const appPersistence = persistence();
  function emit(owner, type, data) {
    const event = { owner, type, data: clone(data), length: JSON.stringify(data).length };
    if (type.length > 100 || type === '*' || event.length > 10000) {
      rejectedEvents.push(event);
      throw new Error('Eventgrenze überschritten: ' + type + ', ' + event.length + ' Zeichen');
    }
    events.push(event);
    return event;
  }
  function content(mode, html, width, height) {
    const view = {
      mode, html, width, height, events: [], closeListeners: [], responsive: false,
      setResponsive(value) { this.responsive = value; },
      getLoadConfiguration: () => ({ setBackgroundColor() {}, setForegroundColor() {}, setText() {} }),
      addCloseListener(listener) { this.closeListeners.push(listener); },
      sendEvent(type, data) { const result = emit(this.user?.getUserId(), type, data); this.events.push(result); },
      replaceWithAppContent(next) {
        next.user = this.user;
        this.replacedBy = next;
        views.push(next);
      }
    };
    return view;
  }
  const bot = { getUserId: () => 999999, getNick: () => 'James', sendPublicMessage: message => { publicMessages.push({ message, at: clock.now() }); } };
  context = vm.createContext({
    Date: clock.Date,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    UserType: { Human: 'human', AppBot: 'bot' }, Gender: { Male: 'male', Female: 'female' },
    AppViewMode: { Headerbar: 'headerbar', Overlay: 'overlay', Popup: 'popup' },
    ChannelJoinPermission: { accepted: () => ({ allowed: true }), denied: reason => ({ allowed: false, reason }) },
    Color: { fromHexString: value => value },
    HTMLFile: function(file, pageData) {
      if (!fs.existsSync(path.join(DIST, 'www', file))) throw new Error('HTML fehlt: ' + file);
      this.path = file; this.pageData = clone(pageData);
    },
    AppContent: {
      headerbarContent: (html, height) => content('headerbar', html, null, height),
      overlayContent: (html, width, height) => content('overlay', html, width, height),
      popupContent: (html, width, height) => content('popup', html, width, height)
    },
    KnuddelsServer: {
      execute(file) {
        if (file !== 'server/core/OnlyMenRelease.js') throw new Error('Nicht vorgesehene Testprobe.');
        vm.runInContext('OnlyMenReleaseProbe(' + JSON.stringify(targetRelease) + ');', context, { filename: file });
      },
      listFiles(directory) {
        const folder = path.resolve(DIST, directory);
        if (folder !== DIST && !folder.startsWith(DIST + path.sep)) throw new Error('Ungültiger Testpfad.');
        return fs.readdirSync(folder, { withFileTypes: true }).filter(entry =>
          !missingAppFiles.has(path.relative(DIST, path.join(folder, entry.name)).split(path.sep).join('/')))
          .map(entry => entry.name + (entry.isDirectory() ? '/' : ''));
      },
      getPersistence: () => appPersistence,
      getChannel: () => ({
        getOnlineUsers: () => online.slice(),
        getChannelConfiguration: () => ({ getChannelRights: () => ({
          getChannelOwners: () => online.filter(user => user.isChannelOwner()),
          getChannelModerators: () => online.filter(user => user.isChannelModerator())
        }) })
      }),
      getUserAccess: () => ({ mayAccess: id => users.some(user => user.getUserId() === id), eachAccessibleUser(callback, parameters = {}) {
        if (parameters.onStart) parameters.onStart(users.length);
        for (let index = 0; index < users.length; index++) { if (callback(users[index], index, users.length) === false) break; }
        if (parameters.onEnd) parameters.onEnd(users.length);
      } }),
      setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
      getDefaultBotUser: () => bot,
      getFullImagePath: file => 'https://images.example.test/' + file,
      getFullSystemImagePath: file => 'https://system.example.test/' + file,
      getDefaultLogger: () => ({ info() {}, warn() {}, error() {} }),
      getAppAccess: () => ({ getOwnInstance: () => ({ isRootInstance: () => true, getRootInstance: () => ({
        updateAppFiles: () => { fileChecks.push(clock.now()); return changedAppFiles.splice(0); },
        invalidateClientCache: () => { cacheInvalidations.push(clock.now()); },
        updateApp: () => { updates.push(clock.now()); return 1; }
      }) }) })
    }
  });
  vm.runInContext("String.prototype.escapeKCode = function() { return String(this).replace(/°/g, ''); };", context);
  const loaded = new Set();
  context.require = file => {
    if (loaded.has(file)) return;
    loaded.add(file);
    vm.runInContext(fs.readFileSync(path.join(DIST, file), 'utf8'), context, { filename: file });
  };
  context.require('main.js');
  const users = [];
  function user(id, options = {}) {
    const storage = persistence();
    const participant = {
      getUserId: () => id, getNick: () => 'Nutzer' + id,
      getAge: () => options.age ?? 25, isAgeVerified: () => options.verified !== false,
      isOnline: () => options.online !== false,
      getGender: () => options.gender ?? 'male', getUserType: () => 'human',
      isChannelOwner: () => options.owner === true,
      isChannelModerator: () => options.moderator === true,
      isAppManager: () => options.manager === true,
      hasProfilePhoto: () => options.photo === true,
      getProfilePhoto: () => 'https://images.example.test/portrait.png',
      getPersistence: () => storage,
      canShowAppViewMode: mode => !(options.unsupported || []).includes(mode),
      messages: [], sendPrivateMessage(message) { this.messages.push(message); },
      postMessages: [], sendPostMessage(subject, text) { this.postMessages.push({ subject, text }); },
      sendAppContent(view) { view.user = this; views.push(view); return session(this); }
    };
    users.push(participant); if (options.online !== false) online.push(participant);
    return participant;
  }
  function seedProfile(participant, values = {}) {
    participant.getPersistence().setObject(context.OM.config.profileKey, Object.assign({
      hasAcceptedPrivacy: true, privacyNoticeVersion: context.OM.config.privacyNoticeVersion,
      privacyAcceptedAt: clock.now(), status: 'Lust auf Nachrichten', alias: '', about: '', vibe: 'Vers',
      relationshipStatus: 'Single', style: 'Spontanes Date', tags: [], customTags: [],
      ageMin: 18, ageMax: 99, showPhoto: false, allowMoments: true
    }, values));
  }
  function session(participant) {
    return { sendEvent: (type, data) => emit(participant.getUserId(), type, data), getAppContent: () => views.filter(view => view.user === participant).at(-1) };
  }
  function receive(participant, type, data = {}) {
    return context.App.onEventReceived(participant, type, data, session(participant));
  }
  return {
    app: context.App, OM: context.OM, context, users, views, events, rejectedEvents,
    targetRelease, missingAppFiles, fileChecks, cacheInvalidations,
    nextVersion: context.OM.version.split('.')[0] + '.' + (Number(context.OM.version.split('.')[1]) + 1),
    appPersistence, writes, rejectedWrites, publicMessages, updates, changedAppFiles,
    user, seedProfile, session, receive,
    start: () => context.App.onAppStart(),
    setOnline: values => { online = values.slice(); },
    advance: clock.advance, pendingTimers: clock.pending,
    reports: () => context.OM.repository.createReportRepository().loadReports(),
    lastView: participant => views.filter(view => view.user === participant).at(-1)
  };
}

// Setzt in Pakete aufgeteilte Listenereignisse wie der ausgelieferte Client zusammen.
function assembled(events, field) {
  const window = {};
  let result;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'project/src/client/app/only-men-list-transfers.js'), 'utf8'), { window });
  const receive = window.OnlyMenListTransfers.create(field, values => { result = values; });
  for (const event of events.slice().reverse()) receive({ data: event.data });
  return result;
}

module.exports = { createHarness, assembled, ROOT, DIST };
