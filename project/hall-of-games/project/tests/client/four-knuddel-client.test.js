const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const client = path.resolve(__dirname, '..', '..', 'src', 'client');
function pngSize(file) { const image = fs.readFileSync(file); return [image.readUInt32BE(16), image.readUInt32BE(20)]; }

test('aktualisiert das 4-Knuddel-Brett nur bei einem neuen Spielzustand', () => {
  const source = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'app', 'four-knuddel-game.js'), 'utf8');
  assert.match(source, /function stateKey\(next\)/);
  assert.match(source, /function stateKey\(next\) \{ return next\.id \+ '\\|' \+ next\.board/);
  assert.match(source, /if \(changed\) \{ previewColumn = -1; renderBoard\(\); renderedKey = stateKey\(next\); \}/);
  assert.match(source, /setInterval\(function \(\) \{ if \(state && state\.phase === 'active'\) \{ refreshTurn\(\); \} \}, 1000\)/);
  assert.doesNotMatch(source, /setInterval[\s\S]*renderBoard/);
  assert.match(source, /if \(enabled !== boardEnabled\) \{ Array\.prototype\.forEach\.call\(board\.children/);
});

test('zeigt die in der Lobby gewählten Knuddel-Farben als Spielsteine', () => {
  const game = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'app', 'four-knuddel-game.js'), 'utf8');
  const css = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'styles', 'four-knuddel.css'), 'utf8');
  assert.match(game, /player\.colour : opponent && opponent\.token === token \? opponent\.colour/);
  assert.match(game, /token === 1 \? 'red' : 'yellow'/);
  assert.match(game, /'\.\.\/\.\.\/assets\/figures\/full\/knuddel-' \+ colour \+ '\.png'/);
  assert.match(css, /\.knuddel\.placed\{animation:drop/);
  assert.match(css, /\.knuddel\{[^}]*object-fit:contain/);
  ['red', 'yellow'].forEach((colour) => {
    const token = path.join(client, 'assets', 'figures', 'full', 'knuddel-' + colour + '.png');
    assert.ok(fs.existsSync(token));
    assert.ok(pngSize(token)[0] > 1000); assert.ok(pngSize(token)[1] > 1000);
  });
});

test('zeigt sieben gut bedienbare Einwurfspalten und hält das Brett vollständig sichtbar', () => {
  const game = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'app', 'four-knuddel-game.js'), 'utf8');
  const html = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'styles', 'four-knuddel.css'), 'utf8');
  const layout = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'styles', 'four-knuddel-layout.css'), 'utf8');
  assert.match(game, /state\.board\[0\]\.forEach\(function \(unused, column\) \{ guides\.appendChild\(guide\(column\)\); \}\)/);
  assert.match(game, /Knuddel in Spalte ' \+ \(column \+ 1\) \+ ' einwerfen/);
  assert.match(html, /class="column-guides" id="column-guides"/);
  assert.match(css, /\.slot\{[^}]*aspect-ratio:1/);
  assert.match(layout, /\.knuddel-board\{[^}]*height:auto;grid-template-rows:repeat\(6,auto\)/);
  assert.match(layout, /\.column-guides\{[^}]*height:44px/);
});

test('zeigt genau eine Ergebnisrückmeldung und platziert die Neu-Partie-Aktion außerhalb des Bretts', () => {
  const html = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'index.html'), 'utf8');
  const game = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'app', 'four-knuddel-game.js'), 'utf8');
  const css = fs.readFileSync(path.join(client, 'games', 'four-knuddel', 'styles', 'four-knuddel.css'), 'utf8');
  assert.match(html, /class="result-card" id="result-card"[\s\S]*id="result-message"[\s\S]*class="play-again"/);
  assert.match(game, /element\('match-status'\)\.textContent = ''; element\('match-status'\)\.hidden = true/);
  assert.match(game, /element\('turn-badge'\)\.hidden = state\.phase === 'finished'/);
  assert.match(game, /element\('result-message'\)\.textContent = next\.notice/);
  assert.match(css, /\.result-card\{display:grid/);
  assert.doesNotMatch(html, /hog-victory\.js/);
});
