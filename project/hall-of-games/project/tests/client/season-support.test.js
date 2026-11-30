const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const client = path.resolve(__dirname, '..', '..', 'src', 'client');

test('zentriert den Hinweis zum geprüften Tageslimit im Saison-Overlay', () => {
  const view = fs.readFileSync(path.join(client, 'app', 'menu-view.js'), 'utf8');
  assert.match(view, /message\.style\.textAlign = area === 'season' \? 'center' : ''/);
});

test('macht die Unterstützung der nächsten Saison ohne laufende Saison verfügbar', () => {
  const season = fs.readFileSync(path.join(client, 'app', 'menu-season.js'), 'utf8');
  assert.match(season, /target = value \? 'die folgende Saison' : 'die nächste Saison'/);
  assert.match(season, /Starttopf für ' \+ target \+ ': ' \+ amount\(support\.potCents\) \+ ' Knuddel\. Deine/);
  assert.match(season, /if \(!value\)[\s\S]*?root\.appendChild\(supportCard\(\)\); return;/);
  assert.match(season, /hog:menu:season-donate/);
});

test('zeigt ein blockiertes Knuddel-Tageslimit eindeutig an und lässt es aktualisieren', () => {
  const season = fs.readFileSync(path.join(client, 'app', 'menu-season.js'), 'utf8');
  const styles = fs.readFileSync(path.join(client, 'styles', 'menu-season.css'), 'utf8');
  assert.match(season, /refresh\.textContent = 'Tageslimit aktualisieren'/);
  assert.match(season, /Client\.executeSlashCommand\('\/knuddelzugriff'/);
  assert.match(season, /channelName/);
  assert.match(season, /Spende wird verarbeitet/);
  assert.match(season, /limited \? 'Tageslimit zu niedrig'/);
  assert.match(styles, /season-join:disabled/);
});
