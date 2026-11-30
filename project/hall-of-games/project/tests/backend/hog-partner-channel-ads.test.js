const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const saved = {}, sent = [], timers = new Map(), cleared = [], state = { now: 1000, online: true, rolls: [] };
  let timerId = 0;
  const storage = { getString: (key, fallback) => saved[key] ?? fallback, setString: (key, value) => { saved[key] = value; } };
  const platform = { getPersistence: () => storage, getDefaultBotUser: () => ({ sendPublicMessage: text => sent.push(text) }), getChannel: () => ({ getOnlineUsers: userType => userType === 'human' ? (state.online ? [{}] : []) : [{ bot: true }] }) };
  const scheduler = { setInterval: (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay }); return id; }, clearInterval: id => { cleared.push(id); timers.delete(id); } };
  const context = { UserType: { Human: 'human' }, HOG: { core: {} }, JSON, Math };
  for (const name of ['HogRandom', 'HogChannelCommandLinks', 'HogScheduledChannelMessages', 'HogChannelReminder', 'HogPartnerChannelContent', 'HogPartnerChannelAds', 'HogLifecycle']) {
    vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/backend/core/' + name + '.js'), 'utf8'), context, { filename: name });
  }
  const createAds = () => context.HOG.core.createPartnerChannelAds(storage, platform, () => state.now, () => state.rolls.length ? state.rolls.shift() : 0, scheduler);
  return { ads: createAds(), reminder: context.HOG.core.createChannelReminder(storage, platform, () => state.now, () => state.rolls.length ? state.rolls.shift() : 0, scheduler), createAds, saved, sent, state, timers, cleared, context };
}
const settings = (intervalMinutes = 30) => ({ enabled: true, intervalMinutes, channels: [{ name: 'Testchannel', templates: ['Besucht unseren Partner: {Channel besuchen|/go Testchannel}'] }] });

test('startet mit sechs bearbeitbaren Partnertexten und versendet erst nach Aktivierung', () => {
  const v = setup();
  const defaults = v.ads.status();
  assert.equal(defaults.enabled, false); assert.equal(defaults.channels.length, 3);
  for (const channel of ['MischWerk', 'OnlyMen']) {
    const templates = defaults.channels.find(group => group.name === channel).templates;
    assert.ok(templates.every(text => text.includes('{Channel}')));
    assert.equal(templates.length, 3);
    assert.ok(templates.every(text => text.length >= 12 && text.length <= 260));
  }
  assert.match(v.ads.sendNow().error, /nicht aktiv/); assert.equal(v.ads.tick(), false);
  assert.equal(v.ads.save({ ...defaults, enabled: true }).error, undefined);
  assert.equal(v.ads.tick(), false);
  assert.equal(v.ads.sendNow().error, undefined);
  assert.match(v.sent[0], /°>MischWerk\|\/go MischWerk<°/);
});

test('verlangt gültige Texte vor der Aktivierung und erlaubt einen bewusst leeren deaktivierten Bestand', () => {
  const v = setup();
  for (const next of [null, {}, { ...settings(), channels: [] }, { ...settings(), channels: [{ name: 'Testchannel', templates: ['kurz'] }] }, { ...settings(), channels: [{ name: 'Testchannel', templates: ['x'.repeat(261)] }] }, { ...settings(), intervalMinutes: 1 }, { ...settings(), channels: [{ name: 'Testchannel', templates: Array(5).fill('Ausreichend langer Werbetext.') }] }]) {
    assert.ok(v.ads.save(next).error);
  }
  assert.equal(v.ads.save({ enabled: false, intervalMinutes: 60, channels: [] }).error, undefined);
  assert.equal(v.sent.length, 0);
  assert.equal(v.createAds().settings().channels.length, 0);
});

test('hält Texte, Aktivierung und Sendezeiten von Channel-Hinweisen unabhängig', () => {
  const v = setup();
  v.reminder.save({ enabled: true, intervalMinutes: 15, templates: ['Dies ist ein allgemeiner Hinweis.'] });
  const reminderBefore = JSON.stringify(v.reminder.status());
  v.ads.save(settings());
  assert.equal(JSON.stringify(v.reminder.status()), reminderBefore);
  v.state.now += 15 * 60000;
  assert.equal(v.reminder.tick(), true); assert.equal(v.ads.tick(), false);
  const reminderAfter = JSON.stringify(v.reminder.status());
  v.ads.sendNow(); assert.equal(JSON.stringify(v.reminder.status()), reminderAfter);
  assert.equal(v.sent[1], 'Besucht unseren Partner: °>Channel besuchen|/go Testchannel<°');
  v.ads.save({ ...settings(), enabled: false });
  v.state.now += 30 * 60000;
  assert.equal(v.ads.tick(), false); assert.equal(v.reminder.tick(), true);
  assert.ok(v.saved['hog:partner-channel-ads-settings']); assert.ok(v.saved['hog:channel-reminder-settings']);
});

test('beginnt nach Aktivierung und manuellem Versand jeweils ein eigenes Intervall', () => {
  const v = setup(); v.ads.save(settings());
  assert.equal(v.ads.tick(), false);
  v.state.now += 30 * 60000 - 1; assert.equal(v.ads.tick(), false);
  v.ads.sendNow(); const next = v.ads.status().nextAt;
  v.state.now = next - 1; assert.equal(v.ads.tick(), false);
  v.state.now = next; assert.equal(v.ads.tick(), true); assert.equal(v.ads.tick(), false);
  assert.equal(v.sent.length, 2);
});

test('behält Einstellungen und letzte Ausgabe über einen Neustart und überspringt leere Channels', () => {
  const v = setup(); v.ads.save(settings()); v.ads.sendNow();
  const status = JSON.stringify(v.ads.status()), restarted = v.createAds();
  assert.equal(JSON.stringify(restarted.status()), status); assert.equal(restarted.tick(), false);
  v.state.now += 30 * 60000; v.state.online = false;
  assert.equal(restarted.tick(), false); assert.match(restarted.sendNow().error, /niemand online/);
  assert.equal(JSON.stringify(restarted.status()), status);
  v.state.online = true; assert.equal(restarted.tick(), true); assert.equal(v.sent.length, 2);
});

test('weist ungültige Änderungen ab, ohne gespeicherte Werbetexte zu ersetzen', () => {
  const v = setup(); v.ads.save(settings()); const before = JSON.stringify(v.ads.status());
  assert.ok(v.ads.save({ ...settings(), channels: [{ name: 'Testchannel', templates: ['x'.repeat(261)] }] }).error);
  assert.equal(JSON.stringify(v.ads.status()), before);
  assert.equal(v.createAds().settings().channels[0].templates[0], 'Besucht unseren Partner: {Channel:Channel besuchen}');
});

test('installiert beide Nachrichtenreihen einmal und beendet ihre Timer beim Herunterfahren', () => {
  const v = setup();
  Object.assign(v.context.HOG.core, { removeLegacyGlobalEntries() {}, showHeaderForPresentUsers() {} });
  v.context.KnuddelsServer = { getDefaultLogger: () => ({ info() {} }) };
  const lifecycle = v.context.HOG.core.createLifecycle({ reminder: v.reminder, partnerAds: v.ads });
  lifecycle.onAppStart(); lifecycle.onAppStart();
  assert.equal(v.timers.size, 2); assert.ok([...v.timers.values()].every(timer => timer.delay === 60000));
  lifecycle.onShutdown(); assert.equal(v.timers.size, 0); assert.deepEqual(v.cleared, [1, 2]);
});

test('speichert drei Channel mit jeweils vier Varianten und weist einen fünften Text sowie vierten Channel ab', () => {
  const v = setup(), channels = ['MischWerk', 'OnlyMen', 'Dritter Channel'].map(name => ({ name, enabled: true, templates: Array.from({ length: 4 }, (_, i) => name + ' – Werbetext Nummer ' + (i + 1)) }));
  assert.equal(v.ads.save({ enabled: true, intervalMinutes: 60, channels }).error, undefined);
  assert.equal(v.createAds().settings().channels.length, 3);
  assert.ok(v.ads.saveChannel(1, { name: 'OnlyMen', templates: Array(5).fill('Ein ausreichend langer Werbetext.') }).error);
  assert.ok(v.ads.save({ enabled: true, intervalMinutes: 60, channels: channels.concat(channels[0]) }).error);
  assert.ok(v.ads.saveChannel(3, channels[0]).error);
  assert.ok(v.ads.saveChannel('0', channels[0]).error);
  assert.ok(v.ads.saveChannel(1, { name: 'mischwerk', templates: channels[1].templates }).error);
  assert.ok(v.ads.saveChannel(1, { name: '', templates: channels[1].templates }).error);
  assert.ok(v.ads.saveChannel(1, { name: 'x'.repeat(65), templates: [] }).error);
  assert.deepEqual(JSON.parse(JSON.stringify(v.ads.settings().channels)), channels);
});

test('hält getrennte Channeländerungen und globale Versandeinstellungen unabhängig', () => {
  const v = setup(), before = v.ads.settings(), third = { name: 'Dritter Channel', enabled: true, templates: ['Ein eigener Text für den dritten Channel.'] };
  assert.equal(v.ads.saveChannel(2, third).error, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(v.ads.settings().channels.slice(0, 2))), JSON.parse(JSON.stringify(before.channels.slice(0, 2))));
  assert.equal(v.ads.saveSettings({ enabled: true, intervalMinutes: 30 }).error, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(v.ads.settings().channels[2])), third);
  assert.equal(v.ads.saveChannel(0, { name: 'MischWerk', templates: [] }).error, undefined);
  assert.equal(v.ads.settings().enabled, true); assert.equal(v.ads.settings().intervalMinutes, 30);
  v.state.rolls = [0, 0]; v.ads.sendNow(); assert.match(v.sent[0], /OnlyMen/);
  v.state.rolls = [.75, 0]; v.ads.sendNow(); assert.equal(v.sent[1], third.templates[0]);
});

test('erhält pausierte Partnerchannel nach Neustart und überspringt sie beim Versand', () => {
  const v = setup(), channels = [
    { name: 'Pausierter Partner', enabled: false, templates: ['Dieser Text darf nicht gesendet werden.'] },
    { name: 'Aktiver Partner', enabled: true, templates: ['Nur dieser Partner darf gesendet werden.'] }
  ];
  assert.equal(v.ads.save({ enabled: true, intervalMinutes: 60, channels }).error, undefined);
  const restarted = v.createAds();
  assert.deepEqual(JSON.parse(JSON.stringify(restarted.settings().channels)), channels);
  for (const roll of [0, .5, .99]) {
    v.state.rolls = [roll, 0];
    assert.equal(restarted.sendNow().error, undefined);
  }
  assert.deepEqual(v.sent, Array(3).fill(channels[1].templates[0]));
  assert.ok(restarted.saveChannel(1, { ...channels[1], enabled: false }).error);
  assert.deepEqual(JSON.parse(JSON.stringify(restarted.settings().channels)), channels);
});

test('wählt zuerst den Channel und danach eine Variante ohne Bevorzugung umfangreicher Textbestände', () => {
  const v = setup(), channels = [{ name: 'Erster', templates: Array(4).fill('Vier Varianten im ersten Channel.') }, { name: 'Zweiter', templates: ['Nur eine Variante im zweiten Channel.'] }, { name: '', templates: [] }];
  v.ads.save({ enabled: true, intervalMinutes: 60, channels });
  v.state.rolls = [.5, .99]; v.ads.sendNow(); assert.equal(v.sent[0], channels[1].templates[0]);
});

test('übernimmt gespeicherte ältere Textlisten verlustfrei in benannte Partnerbereiche', () => {
  const v = setup(), templates = ['Besuche {MischWerk|/go MischWerk} mit guter Musik.', 'Neue Musik in {MischWerk|/go MischWerk} entdecken.', 'Männer treffen in {OnlyMen|/go OnlyMen}.'];
  v.saved['hog:partner-channel-ads-settings'] = JSON.stringify({ enabled: true, intervalMinutes: 90, templates });
  v.saved['hog:partner-channel-ads-last'] = '123';
  const ads = v.createAds(), migrated = ads.settings();
  assert.deepEqual(Array.from(migrated.channels, channel => channel.name), ['MischWerk', 'OnlyMen']);
  assert.deepEqual(Array.from(migrated.channels[0].templates), ['Besuche {Channel} mit guter Musik.', 'Neue Musik in {Channel} entdecken.']);
  assert.equal(ads.status().lastSentAt, 123);
  ads.saveSettings({ enabled: false, intervalMinutes: 120 });
  const stored = JSON.parse(v.saved['hog:partner-channel-ads-settings']);
  assert.equal(stored.templates, undefined); assert.deepEqual(stored.channels.flatMap(channel => channel.templates), ['Besuche {Channel} mit guter Musik.', 'Neue Musik in {Channel} entdecken.', 'Männer treffen in {Channel}.']);
  const custom = Array.from({ length: 12 }, (_, index) => 'Eigener unbekannter Werbetext ' + index);
  v.saved['hog:partner-channel-ads-settings'] = JSON.stringify({ enabled: true, intervalMinutes: 60, templates: custom });
  assert.deepEqual(JSON.parse(JSON.stringify(v.createAds().settings().channels.flatMap(channel => channel.templates))), custom);
});

test('leitet den Beitrittsbefehl nach jeder Umbenennung aus dem gespeicherten Channelnamen ab', () => {
  const v = setup();
  assert.equal(v.ads.saveChannel(0, { name: 'Neue Musik äöü', templates: ['Besuche {Channel} für gute Musik.', 'Musik in {MischWerk|/go MischWerk} entdecken.', 'Komm zu {Radio öffnen|/go MischWerk}.', 'Komm zu °>/go MischWerk<°.'] }).error, undefined);
  assert.equal(v.ads.saveSettings({ enabled: true, intervalMinutes: 60 }).error, undefined);
  for (const roll of [0, .3, .6, .9]) { v.state.rolls = [0, roll]; v.ads.sendNow(); }
  assert.ok(v.sent.every(text => text.includes('|/go Neue Musik äöü<°')));
  assert.ok(v.sent.every(text => !text.includes('/go MischWerk')));
  assert.match(v.sent[2], /°>Radio öffnen\|\/go Neue Musik äöü<°/);
  const current = v.ads.settings().channels[0];
  assert.equal(v.ads.saveChannel(0, { name: 'Noch ein neuer Name', templates: current.templates }).error, undefined);
  v.ads.sendNow(); assert.match(v.sent.at(-1), /\/go Noch ein neuer Name<°/);
});

test('erlaubt den dynamischen Channellink als Text und lehnt Befehlsformatierung im Channelnamen ab', () => {
  const v = setup();
  assert.equal(v.ads.saveChannel(0, { name: 'Musik und Spiele', templates: ['{Channel}'] }).error, undefined);
  v.ads.saveSettings({ enabled: true, intervalMinutes: 60 }); v.ads.sendNow();
  assert.equal(v.sent[0], '°>Musik und Spiele|/go Musik und Spiele<°');
  for (const name of ['Falsch|/go Anderer', 'Falsch°', 'Falsch{Channel}', 'Falsch\nName', 'Falsch<Name>']) {
    assert.ok(v.ads.saveChannel(0, { name, templates: ['{Channel}'] }).error);
  }
  assert.equal(v.ads.settings().channels[0].name, 'Musik und Spiele');
});
