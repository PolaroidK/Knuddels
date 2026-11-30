const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', '..');

test('zeigt den Abschluss als vollständigen Ergebniszustand erst zum serverseitigen Spielende', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'client', 'games', 'knuddelkreuz', 'styles', 'knuddelkreuz.css'), 'utf8');
  const scorecard = fs.readFileSync(path.join(root, 'src', 'client', 'games', 'knuddelkreuz', 'styles', 'knuddelkreuz-scorecard.css'), 'utf8');
  const responsive = fs.readFileSync(path.join(root, 'src', 'client', 'games', 'knuddelkreuz', 'styles', 'knuddelkreuz-responsive.css'), 'utf8');
  const client = fs.readFileSync(path.join(root, 'src', 'client', 'games', 'knuddelkreuz', 'app', 'knuddelkreuz-game.js'), 'utf8');
  const dice = fs.readFileSync(path.join(root, 'src', 'client', 'games', 'knuddelkreuz', 'app', 'knuddelkreuz-dice.js'), 'utf8');
  assert.match(css, /\.finish\[hidden\]\{display:none\}/);
  assert.match(css, /\.finish-ranking/);
  assert.match(scorecard, /\.number-track button\.skipped/);
  assert.match(responsive, /@media\(max-width:560px\)/);
  assert.match(fs.readFileSync(path.join(root,'src/client/games/knuddelkreuz/styles/knuddelkreuz-premium-layout.css'),'utf8'), /\.tabletop-scene/);
  assert.match(client, /if \(!complete\(state\) \|\| resultKey === state\.id\) \{ return; \}/);
  assert.match(client, /HogCrossResults\.render/);
  assert.match(fs.readFileSync(path.join(root, 'src', 'client', 'games', 'knuddelkreuz', 'app', 'knuddelkreuz-results.js'), 'utf8'), /finish-ranking/);
  assert.match(client, /function chooseColour/);
  assert.match(client, /turnDeadline/);
  assert.match(dice, /assets\/dice\/hog-classic-3d/);
  assert.match(dice, /document\.createElement\('img'\)/);
  assert.match(dice, /HogDiceRoll\.play/);
});

test('verankert die Wertungszahlen in der Blattgrafik und hält mobile Trefferflächen erreichbar', () => {
  const folder = path.join(root, 'src', 'client', 'games', 'knuddelkreuz');
  const sheet = fs.readFileSync(path.join(folder, 'styles', 'knuddelkreuz-scorecard.css'), 'utf8');
  const responsive = fs.readFileSync(path.join(folder, 'styles', 'knuddelkreuz-responsive.css'), 'utf8');
  const client = fs.readFileSync(path.join(folder, 'app', 'knuddelkreuz-game.js'), 'utf8');
  const index = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
  assert.match(sheet, /knuddelkreuz-scorecard-wide-v2\.svg/);
  assert.match(responsive, /knuddelkreuz-scorecard-mobile-v2\.svg/);
  assert.match(responsive, /aspect-ratio:1600\/580/);
  assert.match(sheet, /top:calc\(100% \* var\(--row-y\) \/ var\(--sheet-units\)\)/);
  assert.match(responsive, /width:740px;min-width:740px/);
  assert.match(sheet, /width:44px;height:44px;min-height:44px/);
  assert.match(index, /id="sheet-navigation"/);
  assert.match(index, /Wertungsblatt, horizontal verschiebbar/); assert.doesNotMatch(index, /Wische seitlich zu allen Zahlen/);
  assert.match(index, /Wertungsblatt, horizontal verschiebbar/);
  assert.doesNotMatch(client, /button\.textContent\s*=\s*value/);
  assert.match(fs.readFileSync(path.join(folder,'app','knuddelkreuz-sheet.js'),'utf8'), /button\.setAttribute\('aria-label', row\.label \+ ' ' \+ value/);
});
