const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(hour, random, storage) {
  const sent = [], context = { HOG: { core: {} }, KnuddelsServer: { getDefaultBotUser: () => ({ sendPublicMessage: (text) => sent.push(text) }), getPersistence: () => storage } };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogRandom.js'), 'utf8'), context, { filename: 'HogRandom.js' });
  const source = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogChannelGreeting.js');
  vm.runInNewContext(fs.readFileSync(source, 'utf8'), context, { filename: 'HogChannelGreeting.js' });
  return { greeting: context.HOG.core.createChannelGreeting(() => ({ getHours: () => hour }), random), sent, create: context.HOG.core.createChannelGreeting };
}

test('begrüßt neue Spieler öffentlich mit fünf Varianten je Tageszeit', () => {
  [[2, 'night', /Nacht/], [8, 'morning', /Morgen|Moin/], [14, 'day', /Tag|Mahlzeit/], [20, 'evening', /Abend/]].forEach(([hour, period, timeReference]) => {
    const variants = new Set();
    [0, .2, .4, .6, .8].forEach((random) => { const { greeting, sent } = load(hour, () => random), user = { getNick: () => 'Alex', getProfileLink: () => '°>_Alex|/w "<°' }; assert.equal(greeting.periodForHour(hour), period); assert.equal(greeting.announce(user), true); assert.match(sent[0], /°>_Alex\|\/w "<°/); assert.match(sent[0], timeReference); assert.doesNotMatch(sent[0], /^_/); variants.add(sent[0]); });
    assert.equal(variants.size, 5);
  });
});

test('verzichtet ohne Spielername auf eine öffentliche Begrüßung', () => {
  const { greeting, sent } = load(14, () => 0);
  assert.equal(greeting.announce({}), false); assert.equal(sent.length, 0);
});

test('verwendet den von Knuddels vorformatierten klickbaren Profillink', () => {
  const { greeting } = load(14, () => 0), user = { getNick: () => 'Alex', getProfileLink: () => '°>_Alex|/w "<°' }, output = greeting.textFor(user);
  assert.match(output, /°>_Alex\|\/w "<°/);
  assert.equal((output.match(/Alex/g) || []).length, 1);
  assert.doesNotMatch(greeting.textFor({ getNick: () => 'Alex', getProfileLink: () => '' }), /Alex/);
});

test('speichert zusätzliche vollständige Begrüßungstexte mit Profilplatzhalter', () => {
  const storage = { value: '', getString: () => storage.value, setString: (key, value) => { storage.value = value; } };
  const loaded = load(14, () => 0, storage), greeting = loaded.create(() => ({ getHours: () => 14 }), () => 0, storage);
  const templates = greeting.templates();
  templates.day[0] = 'Hallo {nick}, willkommen zu deiner Spielrunde!';
  templates.day.push('{nick}, deine nächste Runde wartet schon auf dich!');
  assert.equal(greeting.saveTemplates(templates).error, undefined);
  assert.match(storage.value, /Hallo \{nick\}/);
  assert.equal(greeting.templates().day.length, 6);
  templates.evening[0] = 'Hallo ohne Profilplatzhalter';
  assert.match(greeting.saveTemplates(templates).error, /\{nick\}/);
});

test('bindet die Begrüßung ausschließlich an den Beitritt in den Channel', () => {
  const lifecycle = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogLifecycle.js'), 'utf8');
  const application = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogApplicationComposition.js'), 'utf8');
  assert.match(application, /greeting = HOG\.core\.createChannelGreeting\(\)/);
  assert.match(lifecycle, /onUserJoined: function \(user\) \{ if \(profileAchievements && profileAchievements\.migrateHumanHistory\) \{ profileAchievements\.migrateHumanHistory\(user, registry\.playedGameIds\(user\)\); \} header\.showTab\(user\); if \(greeting\) \{ greeting\.announce\(user\); \} \}/);
  assert.doesNotMatch(lifecycle, /onAppStart[^}]*greeting\.announce/);
});
