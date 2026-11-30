const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { installViews } = require('../support/backend-views');

const ui = path.resolve(__dirname, '../../src/backend/ui');
function load(name, context) { vm.runInNewContext(fs.readFileSync(path.join(ui, name), 'utf8'), context, { filename: name }); }
function setup() {
  const events = [], access = { overview: () => [{ id: 'knuno', title: 'Knuno', number: 1, locked: false }], set: (user, id, locked) => ({ gameId: id, title: 'Knuno', locked }) };
  let testMode = false;
  const tools = { gameAccess: access, accessAnnouncements: { templates: () => [{ key: 'locked', text: '{{game}} gesperrt' }, { key: 'opened', text: '{{game}} offen' }], saveTemplates: () => ({ message: 'Gespeichert.' }) }, lobbyAnnouncement: { text: () => '🎮 {{player}} eröffnet {{game}}. {{join}}', save: () => ({ message: 'Gespeichert.' }) }, catalog: { list: () => [{ id: 'knuno', title: 'Knuno' }] }, testMode: { isEnabled: () => testMode, set: (user, enabled) => { testMode = enabled; return { enabled }; } }, season: { active: () => null, start: () => ({ number: 1 }), end: () => ({ number: 1 }) }, donation: { templates: () => [{ key: 'one', text: '{{supporter}} {{amount}}' }], saveTemplates: () => ({ message: 'Gespeichert.' }) }, reserve: { isOwner: (user) => String(user.getUserId()) === '30807197', status: () => ({ seasonCarryCents: 500, functionCents: 300, ledger: [] }), deposit: () => ({ message: 'Reserviert.' }), restore: () => ({ message: 'Freigegeben.' }) }, results: { templates: () => ['a', 'b', 'c'], saveTemplates: () => ({}) }, greeting: { templates: () => ({ day: [], night: [], morning: [], evening: [] }), saveTemplates: () => ({}) }, updateAnnouncement: { text: () => 'Öffentliche Update-Ansage für HOG.', butlerText: () => 'Butler-Meldung für den Neustart der Hall of Games.', save: () => ({ message: 'Gespeichert.' }), saveButler: () => ({ message: 'Gespeichert.' }) }, reports: { list: () => [{ nick: 'Alex', text: 'Fehler', at: 1 }] }, delivery: { status: () => ({ configured: true, endpoint: 'https://example.test', queued: 2 }), configure: () => ({ message: 'Gespeichert.' }), enqueue: (report) => { tools.queued = report; }, deliver: () => { tools.deliveryCalls = (tools.deliveryCalls || 0) + 1; } }, reminder: { status: () => ({ enabled: true, intervalMinutes: 60, templates: ['{Newsletter}'], lastSentAt: 1, nextAt: 2 }), save: () => ({ message: 'Channel-Hinweise gespeichert.' }), sendNow: () => ({ message: 'Channel-Hinweis wurde öffentlich gesendet.' }) }, newsletter: { topics: () => [], templates: () => ({}), history: () => [], saveTemplates: () => ({}), send: () => ({}), publish: () => ({}) }, updater: { request: () => ({ ok: true, changed: true, seconds: 5 }) } };
  const session = { sendEvent: (type, data) => events.push({ type, data }), remove: () => { session.removed = true; } };
  const user = { getUserId: () => 7, getNick: () => 'Alex', isChannelModerator: () => true, isAppManager: () => true, canShowAppViewMode: () => true, sendAppContent: (view) => { user.view = view; return session; } };
  const context = { HOG: { ui: {}, core: { htmlFile: (name, data) => ({ name, data }), getChannelColours: () => ({}) }, version: '1.0' }, AppViewMode: { Popup: 'popup' }, AppContent: { popupContent: (file, width, height) => ({ file, width, height, setResponsive: () => {} }) }, KnuddelsServer: { getDefaultBotUser: () => ({ sendPrivateMessage: () => {} }) } };
  const views = installViews(context); views.attach(user);
  ['HogGameAccessPermissions.js', 'HogGameAccessProjection.js', 'HogGameAccessActions.js', 'HogGameAccessOverlay.js'].forEach((file) => load(file, context));
  return { overlay: context.HOG.ui.createGameAccessOverlay(tools), events, user, session, tools, views };
}

test('öffnet die MCM-Spielverwaltung als Popup und aktualisiert sie nach einer Aktion', () => {
  const value = setup();
  value.overlay.open(value.user); assert.equal(value.user.view.file.name, 'game-access.html'); assert.equal(value.user.view.width, 860); assert.equal(value.user.view.height, 700);
  value.overlay.onEventReceived(value.user, 'hog:access:test', { enabled: true }, value.session); assert.equal(value.events.at(-1).data.testMode, true); assert.match(value.events.at(-1).data.message, /Solo- und Computerpartien/);
  value.overlay.onEventReceived(value.user, 'hog:access:load', { section: 'newsletter' }, value.session); assert.deepEqual(JSON.parse(JSON.stringify(value.events.at(-1).data.accessMessageTemplates)), [{ key: 'locked', text: '{{game}} gesperrt' }, { key: 'opened', text: '{{game}} offen' }]);
  value.overlay.onEventReceived(value.user, 'hog:access:set', { gameId: 'knuno', locked: true }, value.session); assert.equal(value.events.at(-1).type, 'hog:access:state'); assert.equal(value.events.at(-1).data.message, 'Knuno ist jetzt gesperrt.');
  value.overlay.onEventReceived(value.user, 'hog:access:update', {}, value.session); assert.match(value.events.at(-1).data.message, /Aktualisierung angefordert.*5 Sekunden/); assert.equal(value.events.at(-1).data.reportCount, 1);
  value.overlay.onEventReceived(value.user, 'hog:access:load', { section: 'updates' }, value.session); assert.equal(value.events.at(-1).data.updateButlerMessage, 'Butler-Meldung für den Neustart der Hall of Games.');
  value.overlay.onEventReceived(value.user, 'hog:access:load', { section: 'newsletter' }, value.session); assert.match(value.events.at(-1).data.lobbyAnnouncement, /\{\{player\}\}/);
  value.tools.updater.request = () => ({ ok: true, changed: false, files: [] }); value.overlay.onEventReceived(value.user, 'hog:access:update', {}, value.session); assert.match(value.events.at(-1).data.message, /Keine geänderten Dateien gefunden/);
  value.overlay.onEventReceived(value.user, 'hog:access:bugs', {}, value.session); assert.deepEqual(JSON.parse(JSON.stringify(value.events.at(-1))), { type: 'hog:access:bugs', data: { reports: [] } });
  value.overlay.onEventReceived(value.user, 'hog:access:save-reminders', { settings: {} }, value.session); assert.equal(value.events.at(-2).type, 'hog:access:section'); assert.equal(value.events.at(-2).data.reminder.enabled, true); assert.match(value.events.at(-1).data.message, /Channel-Hinweise gespeichert/);
  value.overlay.onEventReceived(value.user, 'hog:access:bug-receiver', { url: 'https://example.test', token: 'a'.repeat(40) }, value.session); assert.deepEqual(value.tools.queued, { nick: 'Alex', text: 'Fehler', at: 1 }); assert.match(value.events.at(-1).data.message, /Vorhandene Meldungen/);
  value.overlay.onEventReceived(value.user, 'hog:access:bug-receiver-send', {}, value.session); assert.equal(value.tools.deliveryCalls, 1); assert.match(value.events.at(-1).data.message, /Ausstehende Meldungen/); assert.deepEqual(JSON.parse(JSON.stringify(value.events.at(-1).data.bugReceiver)), { configured: true, endpoint: 'https://example.test', queued: 2 });
  value.overlay.onEventReceived(value.user, 'hog:access:reserve-deposit', { cents: 100 }, value.session); assert.match(value.events.at(-1).data.message, /ausschließlich für Polaroid/);
  value.overlay.onEventReceived(value.user, 'hog:access:close', {}, value.session); assert.equal(value.session.removed, true);
});

test('öffnet /hog mit kompakten Startdaten und lädt Verwaltungsdaten erst danach', () => {
  const value = setup();
  value.tools.newsletter.history = () => Array.from({ length: 100 }, () => ({ text: 'x'.repeat(150) }));
  value.overlay.open(value.user); assert.ok(JSON.stringify(value.user.view.file.data).length <= 9500); assert.equal(value.user.view.file.data.newsletter, undefined);
  value.overlay.onEventReceived(value.user, 'hog:access:connect', {}, value.session); assert.ok(JSON.stringify(value.events.at(-1).data).length <= 9000);
  value.overlay.onEventReceived(value.user, 'hog:access:test', { enabled: true }, value.session);
  assert.ok(JSON.stringify(value.events.at(-1).data).length <= 9000);
  assert.equal(value.events.at(-1).data.testMode, true);
});

test('liefert Buglisten mit großen Bildanhängen innerhalb des Ereignislimits', () => {
  const value = setup(), image = 'A'.repeat(80000);
  value.tools.reports.list = () => [{ id: '42', nick: 'Alex', text: 'Bildfehler', at: 1, version: '1.0', image: { type: 'image/jpeg', data: image } }];
  value.overlay.open(value.user);
  value.overlay.onEventReceived(value.user, 'hog:access:bugs', {}, value.session);
  const sent = value.events.at(-1);
  assert.equal(sent.type, 'hog:access:bugs');
  assert.ok(JSON.stringify(sent.data).length <= 9000);
  assert.deepEqual(JSON.parse(JSON.stringify(sent.data.reports)), []);
});

test('lädt die Reserveverwaltung für Polaroid auch ohne MCM-Rolle nach', () => {
  const value = setup(), events = [], session = { sendEvent: (type, data) => events.push({ type, data }) }, owner = { getUserId: () => 30807197, getNick: () => 'Polaroid', isChannelModerator: () => false, isAppManager: () => false, canShowAppViewMode: () => true, sendAppContent: (view) => { owner.view = view; return session; } };
  value.views.attach(owner); assert.ok(value.overlay.open(owner)); assert.equal(owner.view.file.data.reserveManager, true); assert.equal(owner.view.file.data.reserve, undefined); value.overlay.onEventReceived(owner, 'hog:access:load', { section: 'reserve' }, session); assert.deepEqual(JSON.parse(JSON.stringify(events.at(-1).data.reserve)), { seasonCarryCents: 500, functionCents: 300, ledger: [] });
  value.overlay.onEventReceived(owner, 'hog:access:reserve-deposit', { cents: 100, note: 'Event' }, session); assert.equal(events.at(-1).data.message, 'Reserviert.');
});

test('verweigert /hog normalen Nutzern', () => {
  const value = setup(), regular = { getUserId: () => 8, isChannelModerator: () => false, isAppManager: () => false, canShowAppViewMode: () => true }, messages = [];
  value.overlay.open(regular);
  value.overlay.open(Object.assign(regular, { getUserId: () => 9 }));
  assert.equal(regular.view, undefined);
});

test('ordnet Speicherantworten der konkreten Anfrage zu und meldet Rechtefehler als Fehler', () => {
  const value = setup(); value.overlay.open(value.user);
  value.overlay.onEventReceived(value.user, 'hog:access:save-results', { templates: ['x'], requestId: 'save-42' }, value.session);
  assert.deepEqual(JSON.parse(JSON.stringify(value.events.at(-1).data.actionResult)), { requestId:'save-42', ok:true, type:'hog:access:save-results' });
  value.user.isAppManager = () => false;
  value.overlay.onEventReceived(value.user, 'hog:access:update', { requestId:'update-43' }, value.session);
  assert.equal(value.events.at(-1).data.actionResult.ok, false); assert.equal(value.events.at(-1).data.actionResult.requestId, 'update-43');
  assert.match(value.events.at(-1).data.message, /nur für AppManager/);
});

test('speichert eine Tageszeit ohne die anderen zu überschreiben und hält volle Bestände im Ereignislimit', () => {
  const value = setup(), all = { day:['Tag'], night:['Nacht'], morning:['Morgen'], evening:['Abend'] };
  value.tools.greeting.templates = () => JSON.parse(JSON.stringify(all));
  value.tools.greeting.saveTemplates = (next) => { Object.assign(all,next); return {}; };
  value.overlay.open(value.user);
  const templates = Array.from({length:12}, () => '{nick}' + 'x'.repeat(254));
  const request = {period:'day', templates, requestId:'greetings-1'}; assert.ok(JSON.stringify(request).length < 9000);
  value.overlay.onEventReceived(value.user, 'hog:access:save-greetings', request, value.session);
  assert.deepEqual(all.day, templates); assert.deepEqual(all.night, ['Nacht']); assert.deepEqual(all.morning, ['Morgen']); assert.deepEqual(all.evening, ['Abend']);
  assert.equal(value.events.at(-1).data.actionResult.ok, true);
  assert.ok(value.events.every(event => JSON.stringify(event.data).length <= 9000));
  value.overlay.onEventReceived(value.user, 'hog:access:save-greetings', { period:'__proto__', templates:[] }, value.session);
  assert.equal(value.events.at(-1).data.actionResult.ok, false); assert.match(value.events.at(-1).data.message, /gültige Tageszeit/);
});

test('bestätigt auch unerwartete Speicherfehler als Fehler ohne interne Details auszuliefern', () => {
  const value=setup();value.overlay.open(value.user);
  value.tools.results.saveTemplates=()=>{throw new Error('Interne vertrauliche Diagnose');};
  value.overlay.onEventReceived(value.user,'hog:access:save-results',{templates:[],requestId:'failed-save'},value.session);
  assert.equal(value.events.at(-1).data.actionResult.ok,false);
  assert.equal(value.events.at(-1).data.actionResult.requestId,'failed-save');
  assert.match(value.events.at(-1).data.message,/nicht abgeschlossen/);
  assert.doesNotMatch(value.events.at(-1).data.message,/vertrauliche Diagnose/);
});

test('lädt und speichert Partnerwerbung separat und aktualisiert den nächsten Versand nach manueller Ausgabe', () => {
  const v = setup(), calls = [], settings = { enabled: true, intervalMinutes: 30, channels: Array.from({ length: 3 }, (_, index) => ({ name: 'Partner ' + index, templates: Array(4).fill('Partnerchannel: ' + 'x'.repeat(245)) })) };
  let nextAt = 1;
  v.tools.partnerAds = { status: () => ({ ...settings, nextAt }), saveSettings: value => { calls.push(value); return { message: 'Partnerchannel-Werbung gespeichert.' }; }, saveChannel: (index, value) => { calls.push({ index, value }); return { message: 'Channel gespeichert.' }; }, sendNow: () => { nextAt = 2; return { message: 'Partnerchannel-Werbung wurde öffentlich gesendet.' }; } };
  v.tools.reminder.save = () => { throw new Error('Falsche Nachrichtenreihe'); };
  v.overlay.open(v.user);
  assert.equal(v.user.view.file.data.partnerAds, undefined);
  v.overlay.onEventReceived(v.user, 'hog:access:load', { section: 'partners' }, v.session);
  assert.equal(v.events.at(-1).data.partnerAds.channels.length, 3);
  v.overlay.onEventReceived(v.user, 'hog:access:save-partner-ads', { settings, requestId: 'partners-1' }, v.session);
  assert.deepEqual(calls, [settings]); assert.equal(v.events.at(-1).data.actionResult.ok, true);
  assert.equal(v.events.at(-1).data.actionResult.requestId, 'partners-1');
  v.overlay.onEventReceived(v.user, 'hog:access:save-partner-channel', { index: 2, channel: settings.channels[2], requestId: 'channel-3' }, v.session);
  assert.deepEqual(calls.at(-1), { index: 2, value: settings.channels[2] });
  assert.equal(v.events.at(-1).data.actionResult.requestId, 'channel-3'); assert.equal(v.events.at(-2).type, 'hog:access:section');
  v.overlay.onEventReceived(v.user, 'hog:access:send-partner-ad', { requestId: 'partners-2' }, v.session);
  assert.equal(v.events.at(-2).data.partnerAds.nextAt, 2); assert.match(v.events.at(-1).data.message, /öffentlich gesendet/);
  assert.ok(v.events.every(event => JSON.stringify(event.data).length <= 9000));
});

test('verweigert Partnertexte und Versand ohne die AppManager-Rolle auch bei direkten Ereignissen', () => {
  const v = setup(); let calls = 0;
  v.tools.partnerAds = { status: () => { calls++; return {}; }, saveSettings: () => { calls++; return {}; }, saveChannel: () => { calls++; return {}; }, sendNow: () => { calls++; return {}; } };
  v.user.isAppManager = () => false; v.overlay.open(v.user);
  v.overlay.onEventReceived(v.user, 'hog:access:load', { section: 'partners' }, v.session);
  for (const type of ['hog:access:save-partner-ads', 'hog:access:save-partner-channel', 'hog:access:send-partner-ad']) {
    v.overlay.onEventReceived(v.user, type, { settings: {} }, v.session);
    assert.equal(v.events.at(-1).data.actionResult.ok, false); assert.match(v.events.at(-1).data.message, /nur für AppManager/);
  }
  assert.equal(calls, 0);
});
