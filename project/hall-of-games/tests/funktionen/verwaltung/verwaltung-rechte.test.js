// Rechte und Grenzen der HOG-Verwaltung: Spielsperre, Testmodus, Reserve, Notfallauszahlung und /hog-Verwaltungsansicht.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { BACKEND, loadBackend, plain } = require('../../hilfen/backend');
const { installViews } = require('../../hilfen/backend-views');

const OWNER = '30807197';
const strings = (values = {}) => () => ({ getString: (key, fallback) => key in values ? values[key] : fallback, setString: (key, value) => { values[key] = value; } });

test('nur MCMs sperren Spiele; gesperrte Spiele verschwinden aus Katalog, Start und Lobbybeitritt', () => {
  const messages = [], calls = [];
  const { HOG } = loadBackend(['core/HogGameRegistry.js', 'core/HogGameAccess.js', 'core/HogGameCatalog.js'], { core: [], globals: {
    KnuddelsServer: { getPersistence: strings(), getDefaultBotUser: () => ({ sendPrivateMessage: text => messages.push(text) }) } } });
  const registry = HOG.core.createGameRegistry(), access = HOG.core.createGameAccess(registry), catalog = HOG.game.createGameCatalog(registry, access);
  for (const id of ['knuno', 'knuffeln']) registry.register({ id, catalog: { id, title: id[0].toUpperCase() + id.slice(1) }, open: () => calls.push(id) });
  const moderator = { isChannelModerator: () => true }, guest = { isChannelModerator: () => false };

  assert.equal(access.command(guest, 'lock Knuno'), null); assert.match(messages.at(-1), /nur für Channelmoderatoren/);
  assert.equal(access.isLocked('knuno'), false);
  assert.equal(access.command(moderator, 'lock Knuno').locked, true);
  assert.deepEqual(plain(catalog.list().map(game => game.id)), ['knuffeln']);
  assert.equal(catalog.open({}, 'knuno'), null); assert.deepEqual(calls, []);
  assert.equal(access.command(moderator, 'lock unbekannt'), null); assert.match(messages.at(-1), /nicht gefunden/);
  assert.equal(access.command(moderator, 'free 1').locked, false); catalog.open({}, 'knuno'); assert.deepEqual(calls, ['knuno']);

  const lobbies = loadBackend(['core/HogLobbyPanelContent.js', 'core/HogLobbyPresence.js', 'core/HogLobbyStatePublisher.js', 'core/HogLobbyOverlay.js', 'core/HogLobbyFactory.js'], { core: [] }).HOG;
  Object.assign(lobbies.core, { createLobbyGames: () => ({ list: () => [{ id: 'knuno-1' }], cancelAll: () => [], release() {}, onUserLeft() {} }), createGameStats: () => ({ leaderboard: () => [], forUser: () => ({}) }) });
  const lobby = lobbies.core.createLobbyFactory({ gameAccess: { isLocked: () => true } }).create({ gameId: 'knuno', title: 'Knuno', minPlayers: 2, maxPlayers: 2 });
  const user = { canShowAppViewMode: () => true, getUserId: () => 1, getNick: () => 'Alex' };
  assert.equal(lobby.open(user), null); assert.equal(lobby.getOpenGames(user).length, 0);
  assert.equal(lobby.joinFromLink(user, 'knuno-1').error, 'Dieses Spiel ist derzeit leider gesperrt.');
});

test('Testmodus schalten nur MCMs mit AppManager-Recht; er nimmt nur deren Solo- und Computerpartien aus der Wertung', () => {
  const users = {}, deleted = [];
  const { HOG } = loadBackend(['core/HogTestMode.js'], { core: [], globals: {
    KnuddelsServer: { getPersistence: strings(), getDefaultBotUser: () => ({ sendPrivateMessage() {} }), getUser: id => users[id] },
    UserPersistenceObjects: { deleteAll: key => deleted.push(key) }, UserPersistenceNumbers: { deleteAll: key => deleted.push(key) } } });
  const mode = HOG.core.createHogTestMode(), role = (id, moderator, manager) => (users[id] = { getUserId: () => id, isChannelModerator: () => moderator, isAppManager: () => manager });
  const admin = role(1, true, true), player = role(2, false, false);
  for (const user of [player, role(3, true, false), role(4, false, true)]) assert.equal(mode.setFor(user, 'on'), null);
  assert.equal(mode.isEnabled(), false);
  assert.equal(mode.setFor(admin, 'on'), true);
  for (const [game, excluded] of [
    [{ solo: true, players: [{ id: 1 }] }, true],
    [{ players: [{ id: 1 }, { id: 'computer', computer: true }] }, true],
    [{ players: [{ id: 1 }, { id: 2 }] }, false],
    [{ solo: true, players: [{ id: 2 }] }, false],
  ]) assert.equal(mode.excludes(game), excluded, JSON.stringify(game));
  assert.deepEqual(deleted, [], 'Historische Statistiken bleiben unangetastet.');
});

test('Reserve und Notfallauszahlung stehen nur Polaroid zu und buchen erst nach bestätigtem Transfer', () => {
  const numbers = { 'hog:season:jackpot-cents': 1000 }, objects = {}, messages = [];
  const storage = { getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; }, getObject: (key, fallback) => key in objects ? objects[key] : fallback, setObject: (key, value) => { objects[key] = value; } };
  const target = { getUserId: () => 99 };
  const { HOG } = loadBackend(['core/HogReserve.js', 'core/HogEmergencyPayout.js'], { core: [], globals: { KnuddelsServer: { getPersistence: () => storage,
    getUserAccess: () => ({ exists: nick => nick === 'Mia Muster', getUserId: () => 99, mayAccess: () => true, getUserById: () => target }),
    getDefaultBotUser: () => ({ sendPrivateMessage: text => messages.push(text) }) } } });
  const reserve = HOG.core.createHogReserve(storage, OWNER, () => 1234), owner = { getUserId: () => Number(OWNER) }, moderator = { getUserId: () => 7, isChannelModerator: () => true };
  assert.match(reserve.deposit(moderator, 200, 'Event').error, /ausschließlich für Polaroid/);
  reserve.deposit(owner, 300, 'Eventbudget');
  assert.deepEqual([reserve.status().seasonCarryCents, reserve.status().functionCents], [700, 300]);
  assert.match(reserve.spend(owner, 400, 'zu viel').error, /reicht/);

  const transfers = [], pool = { pay: (user, cents, reason, success, failure) => { transfers.push({ cents, success, failure }); return true; } };
  const payout = HOG.core.createEmergencyPayout(pool, reserve, storage, OWNER, () => 1234);
  assert.equal(payout.command(moderator, 'Mia Muster 2'), false);
  assert.equal(payout.command(owner, 'Mia Muster 6'), false, 'Ohne ausreichende Reserve startet keine Auszahlung.');
  assert.equal(transfers.length, 0);
  payout.command(owner, 'Mia Muster 1'); transfers[0].failure('Tageslimit');
  assert.equal(reserve.status().functionCents, 300, 'Ein Transferfehler bucht nichts ab.');
  payout.command(owner, 'Mia Muster 2,50'); assert.equal(reserve.status().functionCents, 300); transfers[1].success();
  assert.equal(reserve.status().functionCents, 50);
  assert.deepEqual(plain(objects['hog:emergency-payout:ledger'].map(entry => entry.status)).sort(), ['failed', 'paid']);
});

function overlay() {
  const events = [], tools = {
    gameAccess: { overview: () => [], set: () => ({}) }, catalog: { list: () => [] },
    testMode: { isEnabled: () => false, set: () => ({}) }, season: { active: () => null }, reports: { list: () => [] },
    reserve: { isOwner: user => String(user.getUserId()) === OWNER, status: () => ({ seasonCarryCents: 500, functionCents: 300, ledger: [] }), deposit: () => ({ message: 'Reserviert.' }) },
    results: { templates: () => [], saveTemplates: () => ({}) },
    greeting: { templates: () => ({ day: ['Tag'], night: ['Nacht'], morning: ['Morgen'], evening: ['Abend'] }), saveTemplates: () => ({}) },
    newsletter: { topics: () => [], templates: () => ({}), history: () => Array.from({ length: 100 }, () => ({ text: 'x'.repeat(150) })) },
    updater: { request: () => ({ ok: true, changed: true, seconds: 5 }) },
  };
  const session = { sendEvent: (type, data) => events.push({ type, data }), remove() {} };
  const person = (id, moderator, manager) => { const user = { getUserId: () => id, getNick: () => 'Nick' + id, isChannelModerator: () => moderator, isAppManager: () => manager, canShowAppViewMode: () => true, sendAppContent: view => { user.view = view; return session; } }; return user; };
  const { context, HOG } = loadBackend([], { core: [], globals: { HOG: { ui: {}, core: { htmlFile: (name, data) => ({ name, data }), getChannelColours: () => ({}) }, version: '1.0' },
    AppViewMode: { Popup: 'popup' }, AppContent: { popupContent: (file, width, height) => ({ file, width, height, setResponsive() {} }) }, KnuddelsServer: { getDefaultBotUser: () => ({ sendPrivateMessage() {} }) } } });
  const views = installViews(context), load = file => vm.runInContext(fs.readFileSync(path.join(BACKEND, 'ui', file), 'utf8'), context, { filename: file });
  ['HogGameAccessPermissions.js', 'HogGameAccessProjection.js', 'HogGameAccessActions.js', 'HogGameAccessOverlay.js'].forEach(load);
  return { overlay: HOG.ui.createGameAccessOverlay(tools), tools, events, session, views, person };
}

test('/hog bleibt normalen Nutzern verschlossen und AppManager-Aktionen prüfen die Rolle bei jedem Ereignis', () => {
  const v = overlay(), regular = v.person(8, false, false), mcm = v.person(7, true, false), owner = v.person(Number(OWNER), false, false);
  [regular, mcm, owner].forEach(user => v.views.attach(user));
  v.overlay.open(regular); assert.equal(regular.view, undefined);

  let calls = 0;
  v.tools.partnerAds = { status: () => ({}), saveSettings: () => { calls++; return {}; }, saveChannel: () => { calls++; return {}; }, sendNow: () => { calls++; return {}; } };
  v.tools.updater.request = () => { calls++; return {}; };
  v.overlay.open(mcm);
  for (const type of ['hog:access:update', 'hog:access:save-partner-ads', 'hog:access:save-partner-channel', 'hog:access:send-partner-ad']) {
    v.overlay.onEventReceived(mcm, type, { settings: {}, requestId: type }, v.session);
    assert.equal(v.events.at(-1).data.actionResult.ok, false, type); assert.match(v.events.at(-1).data.message, /nur für AppManager/);
  }
  v.overlay.onEventReceived(mcm, 'hog:access:reserve-deposit', { cents: 100 }, v.session);
  assert.match(v.events.at(-1).data.message, /ausschließlich für Polaroid/);
  assert.equal(calls, 0);

  assert.ok(v.overlay.open(owner), 'Polaroid erreicht die Reserve auch ohne MCM-Rolle.');
  v.overlay.onEventReceived(owner, 'hog:access:reserve-deposit', { cents: 100, note: 'Event' }, v.session);
  assert.equal(v.events.at(-1).data.message, 'Reserviert.');
});

test('die Verwaltung hält Seiten- und Ereignislimits ein, speichert gezielt und verrät keine internen Fehler', () => {
  const v = overlay(), admin = v.person(7, true, true); v.views.attach(admin);
  const all = { day: ['Tag'], night: ['Nacht'], morning: ['Morgen'], evening: ['Abend'] };
  v.tools.greeting.templates = () => plain(all); v.tools.greeting.saveTemplates = next => { Object.assign(all, next); return {}; };
  v.tools.reports.list = () => [{ id: '42', nick: 'Alex', text: 'Bildfehler', at: 1, image: { type: 'image/jpeg', data: 'A'.repeat(80000) } }];
  v.overlay.open(admin);
  assert.ok(JSON.stringify(admin.view.file.data).length <= 9500);
  v.overlay.onEventReceived(admin, 'hog:access:bugs', {}, v.session);
  const templates = Array.from({ length: 12 }, () => '{nick}' + 'x'.repeat(254));
  v.overlay.onEventReceived(admin, 'hog:access:save-greetings', { period: 'day', templates, requestId: 'g1' }, v.session);
  assert.deepEqual(plain(all), { day: templates, night: ['Nacht'], morning: ['Morgen'], evening: ['Abend'] });
  v.overlay.onEventReceived(admin, 'hog:access:save-greetings', { period: '__proto__', templates: [] }, v.session);
  assert.equal(v.events.at(-1).data.actionResult.ok, false);
  v.tools.results.saveTemplates = () => { throw new Error('Interne vertrauliche Diagnose'); };
  v.overlay.onEventReceived(admin, 'hog:access:save-results', { templates: [], requestId: 'r1' }, v.session);
  assert.equal(v.events.at(-1).data.actionResult.ok, false); assert.doesNotMatch(v.events.at(-1).data.message, /vertrauliche/);
  assert.ok(v.events.every(event => JSON.stringify(event.data).length <= 9000));
});
