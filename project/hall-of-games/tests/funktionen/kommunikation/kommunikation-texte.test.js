// Redaktionelle Channeltexte, Gewinnmeldungen und Profil-Erfolge: gespeicherte Texte bleiben erhalten, Meldungen erfolgen genau einmal.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, plain } = require('../../hilfen/backend');

function storage() {
  const saved = {};
  return { saved, getString: (key, fallback) => key in saved ? saved[key] : fallback, setString: (key, value) => { saved[key] = value; } };
}

function channel(state) {
  const sent = [], store = storage();
  const platform = { getPersistence: () => store, getDefaultBotUser: () => ({ sendPublicMessage: text => sent.push(text) }), getChannel: () => ({ getOnlineUsers: type => type === 'human' && !state.online ? [] : [{}] }) };
  const scheduler = { setInterval: () => 1, clearInterval() {} };
  const { HOG } = loadBackend(['core/HogChannelCommandLinks.js', 'core/HogScheduledChannelMessages.js', 'core/HogChannelGreeting.js', 'core/HogChannelReminder.js', 'core/HogPartnerChannelContent.js', 'core/HogPartnerChannelAds.js'],
    { core: ['core/HogRandom.js'], globals: { UserType: { Human: 'human' }, KnuddelsServer: { getPersistence: () => store, getDefaultBotUser: () => ({ sendPublicMessage: text => sent.push(text) }) } } });
  return { HOG, sent, store, platform, scheduler, reminder: () => HOG.core.createChannelReminder(store, platform, () => state.now, () => 0, scheduler), ads: () => HOG.core.createPartnerChannelAds(store, platform, () => state.now, () => 0, scheduler) };
}

test('Begrüßungen und Channel-Hinweise speichern nur gültige Texte und senden nur aktiviert, nach Intervall und nicht in leere Channels', () => {
  const state = { now: 0, online: true }, v = channel(state);
  const greeting = v.HOG.core.createChannelGreeting(() => ({ getHours: () => 14 }), () => 0, v.store), templates = greeting.templates();
  assert.equal(greeting.announce({}), false, 'Ohne Spielernamen keine öffentliche Begrüßung.');
  templates.day.push('{nick}, deine nächste Runde wartet schon auf dich!');
  assert.equal(greeting.saveTemplates(templates).error, undefined);
  assert.equal(greeting.templates().day.length, 6);
  templates.evening[0] = 'Hallo ohne Profilplatzhalter';
  const before = JSON.stringify(v.store.saved);
  assert.match(greeting.saveTemplates(templates).error, /\{nick\}/); assert.equal(JSON.stringify(v.store.saved), before);

  const reminder = v.reminder();
  assert.match(reminder.sendNow().error, /nicht aktiv/);
  reminder.save({ enabled: true, intervalMinutes: 30, templates: ['📬 {Newsletter} · {Bug} · {Beitreten:knuddelkreuz:lobby-42}'] });
  assert.equal(reminder.tick(), false, 'Vor Ablauf des Intervalls kein Hinweis.');
  state.now = 30 * 60000; state.online = false;
  assert.equal(reminder.tick(), false); assert.match(reminder.sendNow().error, /niemand online/);
  state.online = true; assert.equal(reminder.tick(), true);
  assert.deepEqual(v.sent.slice(-1), ['📬 °>Newsletter|/newsletter<° · °>Bug melden|/bug<° · °>Beitreten|/join knuddelkreuz lobby-42<°']);
});

test('Partnerwerbung behält Einstellungen über einen Neustart, begrenzt Bereiche und Varianten und ersetzt bei ungültigen Änderungen nichts', () => {
  const state = { now: 1000, online: true }, v = channel(state), ads = v.ads();
  const channels = ['MischWerk', 'OnlyMen', 'Dritter Channel'].map(name => ({ name, enabled: true, templates: Array.from({ length: 4 }, (_, i) => name + ' – Werbetext Nummer ' + (i + 1)) }));
  assert.equal(ads.save({ enabled: true, intervalMinutes: 30, channels }).error, undefined);
  ads.sendNow();
  const status = JSON.stringify(ads.status()), restarted = v.ads();
  assert.equal(JSON.stringify(restarted.status()), status);
  assert.equal(restarted.tick(), false, 'Der Neustart beginnt kein neues Intervall.');
  for (const invalid of [
    () => ads.saveChannel(1, { name: 'OnlyMen', templates: Array(5).fill('Ein ausreichend langer Werbetext.') }),
    () => ads.save({ enabled: true, intervalMinutes: 30, channels: channels.concat(channels[0]) }),
    () => ads.saveChannel(3, channels[0]),
    () => ads.saveChannel(1, { name: 'mischwerk', templates: channels[1].templates }),
    () => ads.saveChannel(0, { name: 'MischWerk', templates: ['x'.repeat(261)] }),
  ]) assert.ok(invalid().error);
  assert.deepEqual(plain(v.ads().settings().channels), channels);
});

function results(extra = {}) {
  const messages = [], store = storage();
  const { HOG } = loadBackend(['core/HogGameResultAnnouncement.js'], { core: [], globals: { KnuddelsServer: { getDefaultBotUser: () => ({ sendPublicMessage: text => messages.push(text) }), getUserAccess: () => null, getPersistence: () => store } } });
  return { messages, store, announce: HOG.core.createGameResultAnnouncement(null, null, extra.achievements, extra.testMode) };
}

test('Gewinnmeldungen erscheinen genau einmal nur für menschliche Sieger und gespeicherte Vorlagen bleiben erhalten', () => {
  const v = results(), alex = { id: 'u1', nick: 'Alex' }, bot = { id: 'bot', nick: 'Computer', computer: true };
  const duel = { id: 'knack-4', phase: 'finished', winner: 'u1', players: [alex, bot], result: { values: { u1: 31 } } };
  assert.equal(v.announce.announce({ title: 'Knack' }, duel), true);
  assert.equal(v.announce.announce({ title: 'Knack' }, duel), false);
  for (const [kind, winner] of [['computer', bot], ['solo', alex], ['draw', alex]]) {
    v.announce.announce({ title: 'Test' }, { id: kind, phase: 'finished', winner: kind === 'draw' ? null : winner.id, solo: kind === 'solo', players: [winner] });
  }
  assert.equal(v.messages.length, 1); assert.match(v.messages[0], /_Knack_:.*Alex.*_31 Punkten_/);
  const templates = ['🏆 {{game}}: {{winner}} gewinnt{{score}}!', '🎉 {{winner}} siegt bei {{game}}{{score}}!'];
  assert.equal(v.announce.saveTemplates(templates).error, undefined);
  assert.deepEqual(JSON.parse(v.store.saved[Object.keys(v.store.saved)[0]]), templates);
  for (const invalid of [[], Array(16).fill(templates[0])]) assert.ok(v.announce.saveTemplates(invalid).error);
  assert.equal(results({}).announce.templates().length, 3);
});

test('Profil-Erfolge zählen jede Partie höchstens einmal, ohne Testpartien, und die Bestenliste gibt nicht zugreifbare Personen nicht frei', () => {
  const recorded = [], announce = results({ achievements: { record: (...args) => recorded.push(args) }, testMode: { excludes: game => !!game.testGame } }).announce;
  const duel = { id: 'duel-1', phase: 'finished', winner: 'u1', players: [{ id: 'u1', nick: 'Alex' }, { id: 'u2', nick: 'Sam' }] };
  announce.announce({ id: 'knack', title: 'Knack' }, { ...duel, id: 'test-1', testGame: true });
  announce.announce({ id: 'knack', title: 'Knack' }, duel); announce.announce({ id: 'knack', title: 'Knack' }, duel);
  assert.deepEqual(recorded.map(entry => [entry[0], entry[2]]), [['knack', 'u1']]);

  const numbers = {}, users = { 1: { getPersistence: () => ({ addNumber: (key, amount) => { numbers[key] = (numbers[key] || 0) + amount; }, getNumber: (key, fallback) => numbers[key] ?? fallback, setNumber: (key, value) => { numbers[key] = value; }, getObject: () => ({}), setObject() {} }) } };
  const { HOG } = loadBackend(['core/HogProfileAchievements.js', 'core/HogLeaderboardPlayerLookup.js'], { core: [] });
  const achievements = HOG.core.createProfileAchievements(id => users[id]), game = { phase: 'finished', winner: '1', players: [{ id: '1' }, { id: '2' }] };
  assert.equal(achievements.record('Knack', game, '1'), true); assert.equal(achievements.record('Knack', game, '1'), false);
  assert.equal(numbers[achievements.keys.duels], 1);
  const lookup = HOG.core.createLeaderboardPlayerLookup({ exists: () => true, getUserId: () => 7, mayAccess: () => false, getUserById: () => null });
  assert.match(lookup.find('Nichtzugreifbar').error, /nicht verfügbar/);
});

test('öffentliche Nachrichten des Systemnutzers James werden verschluckt, alle anderen und unvollständige bleiben sichtbar', () => {
  const { HOG } = loadBackend(['core/HogPublicMessageFilter.js'], { core: [] });
  const filter = HOG.core.createPublicMessageFilter(), message = nick => ({ getAuthor: () => ({ getNick: () => nick }) });
  assert.equal(filter.mayShow(message('James')), false);
  assert.equal(filter.mayShow(message('Polaroid')), true);
  assert.equal(filter.mayShow(null), true);
  assert.equal(filter.mayShow({}), true);
});
