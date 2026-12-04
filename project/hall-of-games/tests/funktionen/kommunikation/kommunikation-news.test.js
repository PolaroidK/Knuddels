// Spieler-News, /new und Newsletter: neue Spiele werden zwingend angekündigt, genau einmal vorgestellt und nur an passende Abos versendet.
const test = require('node:test');
const assert = require('node:assert/strict');
const { compilePlayerNews } = require('../../../tools/build-player-news');
const { readPlayerNewsSource } = require('../../hilfen/player-news');
const { loadBackend } = require('../../hilfen/backend');

function story(id, day) {
  return { gameId: id, date: String(day).padStart(2, '0') + '.10.2026', badge: 'NEU', title: id + ' ist da',
    items: [{ tag: 'GAME', tone: 'game', title: 'Gemeinsam spielen', text: 'Lege passende Karten und erreiche als erste Person das Ziel.' }],
    newsletter: 'Lege passende Karten, plane deine Züge und erreiche als erste Person das Ziel. Spiele eine neue Partie gemeinsam mit deinen Freunden.' };
}

test('neue Spielpakete ohne vollständige, spielerrelevante Ankündigung blockieren den Build; der historische Bestand bleibt eingefroren', () => {
  const config = require('../../../contracts/player-news');
  assert.equal(config.legacyPackages.length, 28, 'Den Bestand vom 31.10.2026 nicht um neue Pakete erweitern.');
  const packages = { shared: {}, old: {}, fresh: {} }, base = { legacyPackages: ['old'] };
  const variant = change => { const entry = story('fresh', 31); change(entry); return { ...base, releases: [entry] }; };
  for (const [plan, message] of [
    [{ ...base, releases: [] }, /Neues Spiel fresh.*fehlt/],
    [variant(entry => { delete entry.newsletter; }), /Newsletter-Vorstellung/],
    [variant(entry => { entry.newsletter = 'Zu kurz.'; }), /Newsletter-Vorstellung/],
    [variant(entry => { entry.date = '31.02.2026'; }), /Ungültiges.*Datum/],
    [variant(entry => { entry.items[0].text = 'Das Refactoring ist fertig.'; }), /Interne Themen/],
    [{ ...base, releases: [story('fresh', 31), story('fresh', 31)] }, /doppelte/],
  ]) assert.throws(() => compilePlayerNews(packages, plan), message);
});

test('aktuelle News zeigen höchstens fünf Meldungen, die Chronik alle, reproduzierbar und für /new nur an die anfragende Person', () => {
  const packages = { shared: {}, old: {} }, config = { legacyPackages: ['old'], releases: [], updates: [] };
  for (let day = 1; day <= 6; day++) { packages['game-' + day] = {}; config.releases.push(story('game-' + day, day)); }
  const feed = compilePlayerNews(packages, config);
  assert.deepEqual([feed.current.length, feed.entries.length, feed.current[0].title], [5, 6, 'game-6 ist da']);
  assert.deepEqual(compilePlayerNews(packages, config), feed, 'Die Erzeugung verwendet kein wechselndes Tagesdatum.');

  const messages = [], context = { window: {}, HOG: { core: {} } }, vm = require('node:vm');
  vm.runInNewContext(readPlayerNewsSource('client/app/menu-news-current.js'), context);
  for (const file of ['HogPlayerNews.js', 'HogNewsCommand.js']) vm.runInNewContext(readPlayerNewsSource('backend/core/' + file), context);
  context.HOG.core.createNewsCommand((user, text) => messages.push({ user, text }))({ id: 'alex' });
  assert.equal(messages.length, 1); assert.equal(messages[0].user.id, 'alex');
  for (const entry of context.window.HogMenuNewsCurrent) assert.ok(messages[0].text.includes(entry.date + ' · ' + entry.title), entry.title);
});

function newsletter(topicsFor) {
  const saved = {}, messages = [], users = { 1: { getUserId: () => 1, isOnline: () => true }, 2: { getUserId: () => 2, isOnline: () => false } };
  const store = { getString: (key, fallback) => saved[key] || fallback, setString: (key, value) => { saved[key] = value; } };
  const { context } = loadBackend([], { core: [] });
  for (const file of ['HogPlayerNews.js', 'HogNewsletter.js']) require('node:vm').runInContext(readPlayerNewsSource('backend/core/' + file), context);
  const value = context.HOG.core.createNewsletter({ get: user => ({ newsletterTopics: topicsFor(user.getUserId()) }) }, store, { mayAccess: () => true, getUserById: id => users[id] },
    { sendPrivateMessage: (text, recipients) => messages.push({ to: recipients[0].getUserId(), text }), sendPostMessage: (title, text, recipient) => messages.push({ to: recipient.getUserId(), text }) });
  Object.values(users).forEach(user => value.subscribe(user));
  return { value, saved, messages };
}

test('der Spiele-Newsletter stellt ein neues Spiel genau einmal innerhalb der Nachrichtengrenze vor und erhält eigene Vorlagen', () => {
  const v = newsletter(() => ['games']); v.saved['hog:newsletter-known-games'] = '[]';
  const games = [{ id: 'knuddelkatapult', title: 'Knuddelkatapult' }];
  assert.equal(v.value.syncGames(games).delivered, 2);
  assert.equal(v.value.syncGames(games), null); assert.equal(v.messages.length, 2);
  assert.ok(v.messages.every(message => message.text.length <= 600 && /Öffne \/games/.test(message.text)));
  const templates = v.value.templates(); templates.games.text = 'Meine eigenen Spiele-News: {games}'; templates.season.text = 'Meine Saison: {message}';
  v.saved['hog:newsletter-templates'] = JSON.stringify(templates);
  assert.equal(v.value.templates().games.text, templates.games.text); assert.equal(v.value.templates().season.text, templates.season.text);
});

test('gepflegte Newsletter erreichen nur Personen mit passendem Themen-Abo', () => {
  const v = newsletter(id => id === 1 ? ['season'] : ['games']);
  assert.equal(v.value.publish('season', { message: 'Die Liga startet.' }).delivered, 1);
  assert.equal(v.value.publish('games', { games: 'Knuffeln' }).delivered, 1);
  assert.deepEqual(v.messages.map(message => message.to), [1, 2]);
  assert.match(v.messages[0].text, /Die Liga startet/); assert.match(v.messages[1].text, /Knuffeln/);
});
