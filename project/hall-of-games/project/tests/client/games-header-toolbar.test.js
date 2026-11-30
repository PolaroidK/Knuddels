const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const client = path.resolve(__dirname, '../../src/client');
const read = (file) => fs.readFileSync(path.join(client, file), 'utf8');
test('trennt Hauptnavigation und vollständig erreichbare Zusatzfunktionen', () => {
  const html = read('games-hub.html'), css = read('styles/games-header-mobile.css');
  for (const label of ['Alle Spiele', 'Offene Lobbys', 'Favoriten', 'News', 'Saison', 'Rangliste', 'Hilfe', 'Einstellungen', 'Bug melden']) { assert.ok(html.includes(label), label); }
  assert.deepEqual(Array.from(html.matchAll(/data-menu-area="([^"]+)"/g), (match) => match[1]), ['news', 'season', 'leaderboard', 'player-help', 'settings', 'bug-report']);
  assert.match(html, /id="games-more-toggle"/); assert.match(html, /aria-controls="games-secondary"/);
  assert.match(css, /max-width:1150px/); assert.match(css, /max-width:600px/);
  assert.match(html, /app\/games-navigation.js/); assert.match(html, /app\/open-lobby-indicator.js/);
  assert.match(html, /data-menu-area="player-help"/);
  assert.doesNotMatch(html, /catalog-ribbons-20261003/);
});
test('zeigt proportional erhaltene Motive, lesbare Titel und eine erreichbare Fortsetzung', () => {
  const html = read('games-hub.html'), cards = read('styles/game-catalog-cards.css'), css = read('styles/games-header.css');
  assert.match(cards, /object-fit:contain/); assert.match(cards, /grid-template-columns:repeat\(auto-fill/);
  assert.match(cards, /font:500 13px/); assert.doesNotMatch(cards, /background:url/);
  for (const id of ['catalog-progress', 'catalog-more', 'catalog-resize', 'game-grid']) { assert.ok(html.includes('id="' + id + '"')); }
  assert.match(css, /overflow-y:auto/); assert.match(css, /scrollbar-width:thin/);
  assert.match(read('app/game-catalog-view.js'), /Deine Favoriten warten auf dich/);
  assert.match(read('app/game-catalog-view.js'), /Alle Spiele erreicht/);
  assert.match(read('app/game-catalog-cards.js'), /game.catalogTitle \|\| game.title/);
});
test('stellt Startseite und Katalogauswahl eindeutig dar und begrenzt die Headerhöhe', () => {
  assert.match(read('games-hub.html'), /aria-label="Zur Startseite"/);
  assert.match(read('app/games-header.js'), /aria-pressed/);
  assert.match(read('app/games-header-size.js'), /Math.max\(20, Math.min\(500, height\)\)/);
  assert.match(read('app/games-header-size.js'), /HEADERBAR/);
  assert.match(read('app/games-header.js'), /requestId/);
  assert.match(read('app/game-favourite-menu.js'), /Escape/);
});
test('behält Spielerhilfe und gemeinsame Menüansichten bei', () => {
  const view = read('app/menu-view.js'), menu = read('menu.html');
  for (const label of ['Spiele finden', 'Direkt beitreten', 'Neuigkeiten lesen', '/games', '/new']) { assert.ok(view.includes(label)); }
  assert.match(view, /area === 'player-help'/); assert.match(menu, /app\/menu-news-current.js/);
  assert.doesNotMatch(menu, /menu-news-(archive|history|current-recent|current-launch-week)\.js/);
  assert.match(read('app/open-lobby-indicator.js'), /hog:open-lobbies:ready/);
  assert.match(read('app/open-lobbies.js'), /hog:open-lobbies:join/);
});
