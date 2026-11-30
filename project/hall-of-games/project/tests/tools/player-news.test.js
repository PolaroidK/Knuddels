const test = require('node:test');
const assert = require('node:assert/strict');
const { compilePlayerNews } = require('../../tools/buildPlayerNews');

test('der historische Bestand bleibt ein eingefrorener Ausgangspunkt für neue Spielpakete', () => {
  const config = require('../../config/player-news');
  assert.equal(config.legacyPackages.length, 28, 'Den Bestand vom 31.10.2026 nicht um neue Pakete erweitern.');
  assert.ok(!config.legacyPackages.includes('knuddelkatapult'));
  assert.equal(new Set(config.legacyPackages).size, 28);
});

function story(id, day) {
  return { gameId: id, date: String(day).padStart(2, '0') + '.10.2026', badge: 'NEU', title: id + ' ist da',
    items: [{ tag: 'GAME', tone: 'game', title: 'Gemeinsam spielen', text: 'Lege passende Karten und erreiche als erste Person das Ziel.' }],
    newsletter: 'Lege passende Karten, plane deine Züge und erreiche als erste Person das Ziel. Spiele eine neue Partie gemeinsam mit deinen Freunden.' };
}

test('ein neues Paket ergänzt automatisch die aktuellen News, die Chronik und die Spielvorstellung', () => {
  const packages = { shared: {}, old: {} }, config = { legacyPackages: ['old'], releases: [], updates: [] };
  for (let day = 1; day <= 6; day++) { packages['game-' + day] = {}; config.releases.push(story('game-' + day, day)); }
  const feed = compilePlayerNews(packages, config);
  assert.equal(feed.current.length, 5); assert.equal(feed.current[0].title, 'game-6 ist da');
  assert.equal(feed.current[4].title, 'game-2 ist da'); assert.equal(feed.entries.length, 6);
  assert.match(feed.entries[0].newsletter, /plane deine Züge/); assert.equal(feed.entries[0].gameId, 'game-6');
  assert.deepEqual(compilePlayerNews(packages, config), feed, 'Die Erzeugung verwendet kein wechselndes Tagesdatum.');
});

test('fehlende Angaben neuer Spiele blockieren den Build statt eine Veröffentlichung zu übergehen', () => {
  const packages = { shared: {}, old: {}, fresh: {} }, config = { legacyPackages: ['old'], releases: [] };
  assert.throws(() => compilePlayerNews(packages, config), /Neues Spiel fresh.*fehlt/);
  config.releases = [story('fresh', 31)]; delete config.releases[0].newsletter;
  assert.throws(() => compilePlayerNews(packages, config), /Newsletter-Vorstellung/);
  config.releases[0].newsletter = 'Zu kurz.';
  assert.throws(() => compilePlayerNews(packages, config), /Newsletter-Vorstellung/);
});

test('prüft echte Kalenderdaten, eindeutige Paketzuordnung und spielerrelevante Texte', () => {
  const packages = { fresh: {} }, config = { releases: [story('fresh', 31)] };
  config.releases[0].date = '31.02.2026'; assert.throws(() => compilePlayerNews(packages, config), /Ungültiges.*Datum/);
  config.releases = [story('unknown', 31)]; assert.throws(() => compilePlayerNews(packages, config), /Unbekannte/);
  config.releases = [story('fresh', 31), story('fresh', 31)]; assert.throws(() => compilePlayerNews(packages, config), /doppelte/);
  config.releases = [story('fresh', 31)]; config.releases[0].items[0].text = 'Das Refactoring ist fertig.';
  assert.throws(() => compilePlayerNews(packages, config), /Interne Themen/);
});
