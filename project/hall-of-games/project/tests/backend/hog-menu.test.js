const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installViews } = require('../support/backend-views');

const core = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core');
const ui = path.resolve(__dirname, '..', '..', 'src', 'backend', 'ui');
function load(folder, file, context) { if (file === 'HogMenuOverlay.js' && !context.HOG.core.viewSessions) { context.__views = installViews(context); } vm.runInNewContext(fs.readFileSync(path.join(folder, file), 'utf8'), context, { filename: file }); }
function user(id, persistence) { return { getUserId: () => id, getNick: () => 'Alex', getPersistence: () => persistence, canShowAppViewMode: () => true, getAppContentSession: () => null }; }

test('speichert HOG-Grundeinstellungen nur bei tatsächlicher Änderung', () => {
  let writes = 0; const data = {}; const persistence = { getObject: (key, fallback) => data[key] || fallback, setObject: (key, value) => { writes += 1; data[key] = value; } };
  const context = { HOG: { core: {} } }; load(core, 'HogUserSettings.js', context);
  const settings = context.HOG.core.createUserSettings(), player = user(1, persistence);
  assert.deepEqual(settings.get(player), { timeout: true, private: false, sound: true, level: 'medium', newsletter: false, newsletterTopics: [] });
  settings.save(player, { timeout: true, private: false, sound: true, level: 'medium', newsletter: false }); assert.equal(writes, 0);
  assert.deepEqual(settings.save(player, { timeout: false, private: true, sound: false, level: 'hard', newsletterTopics: ['games', 'season'] }), { timeout: false, private: true, sound: false, level: 'hard', newsletter: true, newsletterTopics: ['games', 'season'] }); assert.equal(writes, 1);
  data['hog.settings'] = null; assert.deepEqual(settings.get(player), { timeout: true, private: false, sound: true, level: 'medium', newsletter: false, newsletterTopics: [] });
});

test('begrenzt Bugmeldungen, neutralisiert KCode und meldet Online- oder Offline-Teammitglieder', () => {
  let time = 0; const messages = []; const access = { exists: (nick) => nick === 'Polaroid' || nick === 'Chip und Chap', getUserId: (nick) => nick === 'Polaroid' ? 1 : 2, getUserById: (id) => ({ isOnline: () => id === 1 }) };
  const context = { HOG: { version: '1.0', core: {} }, KnuddelsServer: { getUserAccess: () => access, getDefaultBotUser: () => ({ sendPrivateMessage: (text, users) => messages.push(['private', text, users.length]), sendPostMessage: (topic, text) => messages.push(['post', topic, text]) }) } };
  const stored = {}, storage = { getString: (key, fallback) => stored[key] || fallback, setString: (key, value) => { stored[key] = value; } }, sandbox = vm.createContext(context); vm.runInContext('String.prototype.escapeKCode = function () { return String(this).replace(/<[^>]+>/g, ""); };', sandbox); vm.runInContext(fs.readFileSync(path.join(core, 'HogBugReport.js'), 'utf8'), sandbox, { filename: 'HogBugReport.js' }); const reports = context.HOG.core.createBugReport(() => time, storage), player = user(77, { getObject: () => ({}), setObject() {} });
  assert.equal(reports.submit(player, 'Fehler\n<kcode>mit Details').ok, true); assert.equal(messages.length, 2); assert.match(messages[0][1], /Fehler mit Details/); assert.doesNotMatch(messages[0][1], /<kcode>/);
  assert.match(reports.submit(player, 'Noch einmal').error, /fünf Minuten/); time = 300000; assert.equal(reports.submit(player, 'Erneut').ok, true);
  assert.equal(reports.remove([reports.list()[0]]), 1); assert.equal(reports.list().length, 1); assert.ok(reports.list()[0].id); assert.equal(reports.removeDelivered(reports.list()[0].id), 1); assert.equal(reports.list().length, 0);
});

test('nummeriert neue Bugmeldungen ab 1 und übernimmt ein angehängtes Bild', () => {
  const stored = {}, numbers = {}, context = { HOG: { version: '1.0', core: {} }, KnuddelsServer: { getUserAccess: () => ({ exists: () => true, getUserId: () => 1, getUserById: () => ({ isOnline: () => true }) }), getDefaultBotUser: () => ({ sendPrivateMessage() {}, sendPostMessage() {} }) } }, sandbox = vm.createContext(context), storage = { getString: (key, fallback) => stored[key] || fallback, setString: (key, value) => { stored[key] = value; }, getNumber: (key, fallback) => Object.prototype.hasOwnProperty.call(numbers, key) ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; } }, player = user(77, { getObject: () => ({}), setObject() {} });
  vm.runInContext('String.prototype.escapeKCode = function () { return String(this); };', sandbox); vm.runInContext(fs.readFileSync(path.join(core, 'HogBugReport.js'), 'utf8'), sandbox, { filename: 'HogBugReport.js' });
  const reports = context.HOG.core.createBugReport(() => 1, storage); assert.equal(reports.submit(player, 'Bild', { type: 'image/jpeg', data: 'YWJj' }).ok, true); assert.equal(reports.list()[0].id, '1'); assert.deepEqual(JSON.parse(JSON.stringify(reports.list()[0].image)), { type: 'image/jpeg', data: 'YWJj' });
  assert.equal(reports.submit({ getUserId: () => 78, getNick: () => 'Bea' }, 'Nächste').ok, true); assert.equal(reports.list()[0].id, '2');
});

test('trennt Spieler- und MCM-Slash-Befehle', () => {
  const application = fs.readFileSync(path.join(core, 'HogApplicationComposition.js'), 'utf8');
  assert.match(application, /app\.chatCommands\.bug = function \(user\) \{ menu\.open\(user, 'bug-report'\); \}/);
  assert.match(application, /app\.chatCommands\.games = function \(user\) \{ header\.showHub\(user\); \}/);
  assert.match(application, /app\.chatCommands\.newsletter = newsletterCommand/);
  assert.doesNotMatch(application, /app\.chatCommands\.helpme/);
  assert.match(application, /app\.chatCommands\.join = joinLobby/);
  assert.match(application, /app\.chatCommands\.hog = function \(user, params\) \{ if \(!String\(params \|\| ''\)\.replace\(\/\\s\/g, ''\)\) \{ accessOverlay\.open\(user\); \} else \{ gameAccess\.command\(user, params\); \} \}/);
  assert.match(application, /app\.chatCommands\.update = function \(user\) \{ updater\.request\(user\); \}/);
  assert.doesNotMatch(application, /app\.chatCommands\.(hogtest|hogsaison|hogmeldungen|hogupdate)/);
  assert.doesNotMatch(application, /app\.chatCommands\.hogbug/);
  assert.doesNotMatch(application, /app\.chatCommands\.hoghelp/);
  assert.doesNotMatch(application, /app\.chatCommands\.hogjoin/);
  assert.doesNotMatch(application, /HogBugCommands/);
});

test('öffnet per Newsletter-Befehl die Themenauswahl und erlaubt die Abmeldung', () => {
  const context = { HOG: { core: {} } }; load(core, 'HogNewsletterCommand.js', context);
  const saved = [], messages = [], opened = [], player = user(1, { getObject: () => ({}), setObject() {} });
  const command = context.HOG.core.createNewsletterCommand({ save: (entry, value) => saved.push([entry, value]) }, (entry, text) => messages.push([entry, text]), { open: (entry, area) => opened.push([entry, area]) });
  command(player); assert.deepEqual(opened, [[player, 'newsletter']]); assert.equal(saved.length, 0); assert.equal(messages.length, 0);
  command(player, 'aus'); assert.deepEqual(saved[0][1], { newsletter: false, newsletterTopics: [] }); assert.match(messages[0][1], /keine Hall-of-Games-Newsletter/);
});

test('schaltet offene Menübereiche lokal und lädt nur die Bestenliste neu', () => {
  const sent = [], opens = []; let current = null; const player = user(1, { getObject: () => ({}), setObject() {} });
  player.getAppContentSession = () => current; player.sendAppContent = (content) => { opens.push(content); current = { sendEvent: (type, data) => sent.push({ type, data }), remove() {} }; return current; };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}), assetPath: (pathname) => pathname, htmlFile: (pathname, data) => new context.HTMLFile(pathname, data) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, AppContent: { overlayContent: (file, width, height) => ({ file, width, height, setResponsive() {} }) }, HTMLFile: function (name, data) { this.name = name; this.data = data; }, JSON };
  let rankingCalls = 0; load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); const menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: () => ({ ok: true }) }, () => { rankingCalls += 1; return {}; });
  menu.open(player, 'settings'); menu.open(player, 'news'); assert.equal(opens.length, 1); assert.equal(opens[0].file.data.area, 'settings'); assert.deepEqual(sent[0], { type: 'hog:menu:view', data: { area: 'news' } }); assert.equal(rankingCalls, 0);
  menu.open(player, 'leaderboard'); assert.equal(sent[1].type, 'hog:menu:state'); assert.equal(sent[1].data.area, 'leaderboard'); assert.equal(rankingCalls, 1);
});

test('liefert den ersten Menüinhalt bereits mit der Overlay-Ansicht', () => {
  const opens = [], player = user(1, { getObject: () => ({}), setObject() {} });
  player.sendAppContent = (content) => { opens.push(content); return { remove() {} }; };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}), assetPath: (pathname) => pathname, htmlFile: (pathname, data) => new context.HTMLFile(pathname, data) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, AppContent: { overlayContent: (file) => ({ file, setResponsive() {} }) }, HTMLFile: function (name, data) { this.name = name; this.data = data; }, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({ sound: true }) }, { submit: () => ({ ok: true }) }, () => ({})).open(player, 'settings');
  assert.deepEqual(opens[0].file.data.initialMenuState.settings, { sound: true }); assert.equal(opens[0].file.data.initialMenuState.area, 'settings');
});

test('deaktiviert die native Menü-Ladeansicht bereits vor dem Öffnen', () => {
  const opens = [], player = user(1, { getObject: () => ({}), setObject() {} }), changes = [], loading = { enabled: true, setEnabled(value) { changes.push(value); this.enabled = value; } };
  player.sendAppContent = (content) => { assert.equal(loading.enabled, false); opens.push(content); return { remove() {} }; };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}), assetPath: (pathname) => pathname, htmlFile: (pathname, data) => new context.HTMLFile(pathname, data) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, AppContent: { overlayContent: (file) => ({ file, getLoadConfiguration: () => loading, setResponsive() {} }) }, HTMLFile: function (name, data) { this.name = name; this.data = data; }, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: () => ({ ok: true }) }, () => ({})).open(player, 'settings');
  assert.deepEqual(changes, [false]); assert.equal(opens.length, 1);
});

test('erkennt ein geöffnetes Menü auch bei einem neuen Sitzungs-Wrapper', () => {
  const sent = [], opens = []; let current; const player = user(1, { getObject: () => ({}), setObject() {} });
  let content;
  player.getAppContentSession = () => current; player.sendAppContent = (view) => { content = view; opens.push(true); current = { getAppContent: () => content, sendEvent: (type, data) => sent.push({ type, data }), remove() {} }; return current; };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}), assetPath: (pathname) => pathname, htmlFile: (pathname, data) => new context.HTMLFile(pathname, data) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, AppContent: { overlayContent: () => ({ setResponsive() {} }) }, HTMLFile: function () {}, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); const menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: () => ({ ok: true }) }, () => ({}));
  menu.open(player, 'settings'); const opened = current.getOpenTimestamp(); current = { getUser: () => player, getAppViewMode: () => 'overlay', getOpenTimestamp: () => opened, getAppContent: () => content, sendEvent: (type, data) => sent.push({ type, data }), remove() {} }; menu.open(player, 'news');
  assert.equal(opens.length, 1); assert.deepEqual(sent.at(-1), { type: 'hog:menu:view', data: { area: 'news' } });
});

test('zeigt im Overlay nur den jeweils angeforderten Inhalt', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'menu.html'), 'utf8');
  const view = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'menu-view.js'), 'utf8');
  const markup = html.replace(/<style>[\s\S]*?<\/style>/, '');
  assert.doesNotMatch(markup, /data-menu-view|menu-tabs/); assert.doesNotMatch(view, /data-menu-view/);
});

test('liefert Ranglisten nur für die aktive Bestenlisten-Ansicht', () => {
  const sent = []; const session = { sendEvent: (type, data) => sent.push({ type, data }) }; const player = user(1, { getObject: () => ({}), setObject() {} });
  player.getAppContentSession = () => session; const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); context.__views.bind(player, session, 'menu', context.AppViewMode.Overlay); let rankingCalls = 0;
  const menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({ timeout: true, private: false, level: 'medium' }), save() {} }, { submit: () => ({ ok: true }) }, () => { rankingCalls += 1; return {}; });
  menu.onEventReceived(player, 'hog:menu:show', { area: 'settings' }, session); assert.equal(rankingCalls, 0);
  menu.onEventReceived(player, 'hog:menu:show', { area: 'leaderboard' }, session); assert.equal(rankingCalls, 1); assert.ok(sent.at(-1).data.rankings);
});

test('liefert für eine Nick-Suche nur die Erfolge des angeforderten Spielers', () => {
  const sent = [], calls = [], session = { sendEvent: (type, data) => sent.push({ type, data }) }, player = user(1, { getObject: () => ({}), setObject() {} });
  player.getAppContentSession = () => session; const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); context.__views.bind(player, session, 'menu', context.AppViewMode.Overlay); const menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: () => ({ ok: true }) }, (entry, nick) => { calls.push([entry, nick]); return { player: { nick: nick }, playerStats: {}, playedGames: [] }; });
  menu.onEventReceived(player, 'hog:menu:show', { area: 'leaderboard', playerNick: 'Bea' }, session);
  assert.deepEqual(calls.at(-1), [player, 'Bea']); assert.equal(sent.at(-1).data.rankings.player.nick, 'Bea');
  assert.match(fs.readFileSync(path.join(core, 'HogApplicationComposition.js'), 'utf8'), /ownPlayer\(user, playerNick\) \|\| HOG\.core\.createLeaderboardPlayerLookup\(\)\.find\(playerNick\)/);
  assert.match(fs.readFileSync(path.join(core, 'HogApplicationComposition.js'), 'utf8'), /samePlayer\(user, player\.user\).*player\.user = user/);
});

test('speichert Newsletter-Themen im geschützten Menüoverlay', () => {
  const sent = [], state = { newsletterTopics: [] }, player = user(1, { getObject: () => ({}), setObject() {} }); const session = { sendEvent: (type, data) => sent.push({ type, data }) };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); context.__views.bind(player, session, 'menu', context.AppViewMode.Overlay); const settings = { get: () => ({ newsletter: state.newsletterTopics.length > 0, newsletterTopics: state.newsletterTopics }), save: (entry, value) => { state.newsletterTopics = value.newsletterTopics || []; } }, newsletter = { subscribe: (entry) => { newsletter.user = entry; } }, menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, settings, { submit: () => ({ ok: true }) }, () => ({}), newsletter);
  menu.onEventReceived(player, 'hog:menu:newsletter', {}, session); assert.deepEqual(state.newsletterTopics, []); assert.match(sent.at(-1).data.message, /wähle/);
  menu.onEventReceived(player, 'hog:menu:newsletter', { topics: ['games', 'season'] }, session); assert.deepEqual(state.newsletterTopics, ['games', 'season']); assert.equal(newsletter.user, player); assert.equal(sent.at(-1).data.area, 'newsletter'); assert.match(sent.at(-1).data.message, /gespeichert/);
  menu.onEventReceived(player, 'hog:menu:newsletter', { topics: [] }, session); assert.deepEqual(state.newsletterTopics, []); assert.match(sent.at(-1).data.message, /abbestellt/);
  menu.onEventReceived(player, 'hog:menu:newsletter', { newsletter: false, topics: ['games'] }, session); assert.deepEqual(state.newsletterTopics, []); assert.match(sent.at(-1).data.message, /abbestellt/);
  menu.onEventReceived(player, 'hog:menu:newsletter', { newsletter: true, topics: [] }, session); assert.deepEqual(state.newsletterTopics, []); assert.match(sent.at(-1).data.message, /mindestens ein/);
});

test('nimmt freiwillige Saisonspenden nur über die getrennte Saisonaktion an', () => {
  const sent = [], player = user(1, { getObject: () => ({}), setObject() {} }), session = { sendEvent: (type, data) => sent.push({ type, data }) };
  const context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); context.__views.bind(player, session, 'menu', context.AppViewMode.Overlay); const donation = { status: () => ({ potCents: 500, pending: false }), donate: (entry, cents) => ({ message: cents === 250 ? 'Danke für deine Spende.' : 'falsch' }) }, menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, { submit: () => ({ ok: true }) }, () => ({}), null, { detailsFor: () => null }, donation);
  menu.onEventReceived(player, 'hog:menu:season-donate', { cents: 250 }, session); assert.equal(sent.at(-1).data.area, 'season'); assert.equal(sent.at(-1).data.seasonSupport.potCents, 500); assert.match(sent.at(-1).data.message, /Danke/);
});

test('setzt einen Bildanhang aus begrenzten Menüpaketen zusammen', () => {
  const sent = [], player = user(1, { getObject: () => ({}), setObject() {} }), session = { sendEvent: (type, data) => sent.push({ type, data }) }, context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); context.__views.bind(player, session, 'menu', context.AppViewMode.Overlay); const reports = { submit: (entry, text, image) => { reports.value = { entry, text, image }; return { ok: true }; } }, menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, reports, () => ({}));
  assert.equal(menu.onEventReceived(player, 'hog:menu:report-image', { uploadId: 'bug12345678', index: 0, total: 2, type: 'image/jpeg', chunk: 'YW' }, session), true);
  assert.equal(menu.onEventReceived(player, 'hog:menu:report-image', { uploadId: 'bug12345678', index: 1, total: 2, type: 'image/jpeg', chunk: 'Jj' }, session), true);
  menu.onEventReceived(player, 'hog:menu:report', { text: 'Mit Bild', imageUploadId: 'bug12345678' }, session);
  assert.deepEqual(JSON.parse(JSON.stringify(reports.value.image)), { type: 'image/jpeg', data: 'YWJj' }); assert.equal(reports.value.text, 'Mit Bild'); assert.match(sent.at(-1).data.message, /Danke/);
});

test('setzt auch einen Bildanhang an der zulässigen Obergrenze aus zwölf Paketen zusammen', () => {
  const sent = [], image = 'A'.repeat(80000), player = user(1, { getObject: () => ({}), setObject() {} }), session = { sendEvent: (type, data) => sent.push({ type, data }) }, context = { HOG: { version: '1.0', core: { getChannelColours: () => ({}) }, ui: {} }, AppViewMode: { Overlay: 'overlay' }, JSON };
  load(ui, 'HogMenuOverlay.js', context); context.__views.attach(player); context.__views.bind(player, session, 'menu', context.AppViewMode.Overlay); const reports = { submit: (entry, text, picture) => { reports.value = { entry, text, picture }; return { ok: true }; } }, menu = context.HOG.ui.createMenuOverlay({ list: () => [] }, { get: () => ({}) }, reports, () => ({})), total = Math.ceil(image.length / 7200);
  assert.equal(total, 12);
  for (let index = 0; index < total; index += 1) { assert.equal(menu.onEventReceived(player, 'hog:menu:report-image', { uploadId: 'bug12345678', index, total, type: 'image/jpeg', chunk: image.slice(index * 7200, (index + 1) * 7200) }, session), true); }
  menu.onEventReceived(player, 'hog:menu:report', { text: 'Mit großem Bild', imageUploadId: 'bug12345678' }, session);
  assert.equal(reports.value.picture.data.length, 80000); assert.equal(reports.value.picture.type, 'image/jpeg'); assert.match(sent.at(-1).data.message, /Danke/);
});

test('versendet gepflegte Newsletter nur an passende Themen-Abos', () => {
  const saved = {}, messages = [], users = { 1: Object.assign(user(1, { getObject: () => ({}) }), { isOnline: () => true }), 2: Object.assign(user(2, { getObject: () => ({}) }), { isOnline: () => false }) }, storage = { getString: (key, fallback) => saved[key] || fallback, setString: (key, value) => { saved[key] = value; } }, context = { HOG: { core: {} }, Date };
  load(core, 'HogNewsletter.js', context); const newsletter = context.HOG.core.createNewsletter({ get: (entry) => ({ newsletterTopics: entry.getUserId() === 1 ? ['season'] : ['games'] }) }, storage, { mayAccess: () => true, getUserById: (id) => users[id] }, { sendPrivateMessage: (text, recipients) => messages.push(['private', text, recipients[0].getUserId()]), sendPostMessage: (title, text, recipient) => messages.push(['post', title, text, recipient.getUserId()]) });
  newsletter.subscribe(users[1]); newsletter.subscribe(users[2]); assert.equal(newsletter.saveTemplates({ games: { title: 'Neue Spiele', text: 'Spiele: {games}' }, season: { title: 'Saison', text: '{message}' }, service: { title: 'Betrieb', text: '{message}' }, events: { title: 'Event', text: '{message}' } }).error, undefined);
  assert.equal(newsletter.publish('season', { message: 'Die Liga startet.' }).delivered, 1); assert.deepEqual(messages[0].slice(0, 1), ['private']); assert.match(messages[0][1], /Die Liga startet/);
  assert.equal(newsletter.publish('games', { games: 'Knuffeln' }).delivered, 1); assert.deepEqual(messages[1].slice(0, 1), ['post']); assert.match(messages[1][2], /Knuffeln/);
  newsletter.publish('events', { message: 'Erstes Event' }); newsletter.publish('events', { message: 'Zweites Event' }); assert.equal(newsletter.history().length, 3); assert.equal(JSON.parse(saved['hog:newsletter-history']).length, 3);
});

test('geänderte Toneinstellungen werden sofort nur für diese Person an geöffnete Ansichten gemeldet', () => {
  const stored = {}, updates = [], player = user(7, { getObject: (key, fallback) => stored[key] || fallback, setObject: (key, value) => { stored[key] = value; } });
  const context = { HOG: { core: { viewSessions: { notify: (...args) => updates.push(args) } } } }; load(core, 'HogUserSettings.js', context);
  const settings = context.HOG.core.createUserSettings(); settings.save(player, { sound: false }); settings.save(player, { sound: false, level: 'hard' });
  assert.equal(updates.length, 1); assert.equal(updates[0][0], player); assert.equal(updates[0][1], 'hog:sound:settings'); assert.deepEqual(updates[0][2], { enabled: false });
  settings.save(player, { sound: true }); assert.equal(updates.length, 2); assert.deepEqual(updates[1][2], { enabled: true });
});
