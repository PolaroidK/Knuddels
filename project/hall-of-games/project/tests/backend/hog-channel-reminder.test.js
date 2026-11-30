const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const saved = {}, sent = [], timers = [], cleared = [], state = { now: 0, random: 0, online: true };
  const storage = { getString: (key, fallback) => Object.prototype.hasOwnProperty.call(saved, key) ? saved[key] : fallback, setString: (key, value) => { saved[key] = value; } };
  const platform = { getPersistence: () => storage, getDefaultBotUser: () => ({ sendPublicMessage: (text) => sent.push(text) }), getChannel: () => ({ getOnlineUsers: () => state.online ? [{}] : [] }) };
  const scheduler = { setInterval: (callback, delay) => { timers.push({ callback, delay }); return timers.length; }, clearInterval: (id) => cleared.push(id) };
  const context = { UserType: { Human: 'human' }, HOG: { core: {} }, JSON, Math };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogRandom.js'), 'utf8'), context, { filename: 'HogRandom.js' });
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogChannelCommandLinks.js'), 'utf8'), context, { filename: 'HogChannelCommandLinks.js' });
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/HogScheduledChannelMessages.js'), 'utf8'), context);
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogChannelReminder.js'), 'utf8');
  vm.runInNewContext(source, context, { filename: 'HogChannelReminder.js' });
  return { reminder: context.HOG.core.createChannelReminder(storage, platform, () => state.now, () => state.random, scheduler), saved, sent, timers, cleared, state };
}

test('liefert den App-neu-Hinweis ausschließlich als editierbaren Standardtext', () => {
  const value = setup(), status = value.reminder.status();
  assert.equal(status.enabled, false); assert.equal(status.templates.some((text) => /Die App ist neu/.test(text)), true); assert.equal(status.templates.some((text) => /\{Newsletter\}/.test(text)), true); assert.equal(status.templates.some((text) => /\{Bug\}/.test(text)), true);
});

test('spielt aktivierte Channel-Hinweise zufällig erst nach dem gewählten Intervall aus', () => {
  const value = setup(), settings = { enabled: true, intervalMinutes: 30, templates: ['📬 Erster Hinweis zum HOG-Newsletter.', '🕹️ Zweiter Hinweis zu den HOG-Neuigkeiten.'] };
  assert.equal(value.reminder.save(settings).error, undefined); assert.equal(value.reminder.tick(), false);
  value.state.now = 30 * 60000; value.state.random = .8; assert.equal(value.reminder.tick(), true); assert.deepEqual(value.sent, [settings.templates[1]]);
  assert.equal(value.reminder.tick(), false); assert.equal(value.reminder.status().nextAt, 60 * 60000);
});

test('wandelt alle bewusst gesetzten Befehlsplatzhalter in anklickbare Befehle um', () => {
  const value = setup(), settings = { enabled: true, intervalMinutes: 60, templates: ['📬 {Games} · {Beitreten:knuddelkreuz:lobby-42} · {Newsletter} · {Newsletter aus} · {Bug} · {HOG öffnen|/hog}'] };
  value.reminder.save(settings); value.reminder.sendNow();
  assert.equal(value.sent[0], '📬 °>Games|/games<° · °>Beitreten|/join knuddelkreuz lobby-42<° · °>Newsletter|/newsletter<° · °>Newsletter aus|/newsletter aus<° · °>Bug melden|/bug<° · °>HOG öffnen|/hog<°');
});

test('sendet weder deaktivierte Hinweise noch öffentliche Meldungen in einen leeren Channel', () => {
  const value = setup();
  assert.match(value.reminder.sendNow().error, /nicht aktiv/);
  assert.equal(value.reminder.save({ enabled: true, intervalMinutes: 60, templates: ['📬 Ein ausreichend langer Channel-Hinweis.'] }).error, undefined);
  value.state.online = false; value.state.now = 60 * 60000; assert.equal(value.reminder.tick(), false); assert.match(value.reminder.sendNow().error, /niemand online/); assert.equal(value.sent.length, 0);
});

test('verwaltet den Minuten-Timer und ist im HOG-Lebenszyklus verdrahtet', () => {
  const value = setup(), application = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogApplicationComposition.js'), 'utf8'), lifecycle = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogLifecycle.js'), 'utf8');
  value.reminder.install(); assert.equal(value.timers[0].delay, 60000); value.reminder.uninstall(); assert.deepEqual(value.cleared, [1]);
  assert.match(application, /reminder = HOG\.core\.createChannelReminder\(\)/); assert.match(lifecycle, /reminder\.install\(\)/); assert.match(lifecycle, /reminder\.uninstall\(\)/);
});
