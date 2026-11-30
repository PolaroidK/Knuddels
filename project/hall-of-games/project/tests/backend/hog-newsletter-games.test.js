const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readPlayerNewsSource } = require('../support/player-news');

function setup() {
  const saved = {}, messages = [], writes = [];
  const storage = { getString: (key, fallback) => saved[key] || fallback, setString: (key, value) => { saved[key] = value; writes.push(key); } };
  const context = { HOG: { core: {} } };
  for (const file of ['HogPlayerNews.js', 'HogNewsletter.js']) { vm.runInNewContext(readPlayerNewsSource('backend/core/' + file), context); }
  const user = { getUserId: () => 7, isOnline: () => false };
  const newsletter = context.HOG.core.createNewsletter({ get: () => ({ newsletterTopics: ['games'] }) }, storage,
    { mayAccess: () => true, getUserById: () => user }, { sendPostMessage: (title, text) => messages.push({ title, text }) });
  newsletter.subscribe(user);
  return { newsletter, saved, messages, writes };
}

test('automatischer Spiele-Newsletter stellt das neue Spiel ausführlich vor und sendet es genau einmal', () => {
  const value = setup(); value.saved['hog:newsletter-known-games'] = '[]';
  const games = [{ id: 'knuddelkatapult', title: 'Knuddelkatapult' }];
  assert.equal(value.newsletter.syncGames(games).delivered, 1);
  const text = value.messages[0].text;
  assert.match(text, /24 unterschiedlichen Leveln/); assert.match(text, /Holz, Stein und Glas/);
  assert.match(text, /Fortschritt und persönliche Bestwerte/); assert.match(text, /Öffne \/games/);
  assert.ok(text.length >= 350 && text.length <= 600); assert.doesNotMatch(text, /\{details\}/);
  assert.equal(value.newsletter.syncGames(games), null); assert.equal(value.messages.length, 1);
});

test('aktualisiert ausschließlich die unveränderte kurze Standardvorlage und erhält eigene Texte', () => {
  const value = setup(), templates = value.newsletter.templates();
  templates.games.text = 'Entdecke jetzt: {games}.'; templates.season.text = 'Meine Saison: {message}';
  value.saved['hog:newsletter-templates'] = JSON.stringify(templates);
  const upgraded = value.newsletter.templates();
  assert.match(upgraded.games.text, /\{details\}/); assert.equal(upgraded.season.text, templates.season.text);
  const writes = value.writes.length; value.newsletter.templates(); assert.equal(value.writes.length, writes);
  upgraded.games.text = 'Meine eigenen Spiele-News: {games}';
  value.saved['hog:newsletter-templates'] = JSON.stringify(upgraded);
  assert.equal(value.newsletter.templates().games.text, upgraded.games.text); assert.equal(value.messages.length, 0);
});

test('lange Spielvorstellungen erhalten den Einstieg zum Spiel und bleiben innerhalb der Nachrichtengrenze', () => {
  const value = setup();
  value.newsletter.publish('games', { games: 'Spiel '.repeat(48), details: 'Eine ausführliche Spielvorstellung. '.repeat(20) });
  assert.ok(value.messages[0].text.length <= 600); assert.match(value.messages[0].text, /Öffne \/games/);
  assert.match(value.messages[0].text, /Viel Spaß!/);
});

test('Knuddelmeister erhält die ausführliche Vorstellung mit Kartentausch und beiden Siegwegen', () => {
  const value=setup(); value.saved['hog:newsletter-known-games']='[]';
  assert.equal(value.newsletter.syncGames([{id:'knuddelmeister',title:'Knuddelmeister'}]).delivered,1);
  const text=value.messages[0].text; assert.match(text,/5×5-Tempelbrett/); assert.match(text,/Bewegungskarten/);
  assert.match(text,/gegnerischen Meister oder erreiche seinen Tempel/); assert.match(text,/drei Computerstufen/);
  assert.ok(text.length>=350 && text.length<=600); assert.match(text,/Öffne \/games/);
});
