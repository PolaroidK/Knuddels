const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

function client(name) { return fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'app', 'pool', name), 'utf8'); }

test('zeigt während eines bestätigten Stoßes keinen abgelaufenen Zug an', () => {
  const source = client('game-shell.js');
  assert.match(source, /match\.rolling = true; match\.turnDeadline = 0/);
  assert.match(source, /rolling \? 'Stoß läuft – warte bis alle Kugeln ruhen\.'/);
});

test('verarbeitet Computerstöße und beendet sie bei einem finalen Serverzustand', () => {
  const source = client('game-shell.js'), computer = client('pool-computer-shot.js');
  assert.match(source, /if \(computerShot\.isActive\(\)\) \{ return; \}/);
  assert.match(source, /pendingState = state; return;/);
  assert.match(source, /if \(state\.phase === 'finished'\) \{ feedback\.stop\(\); gameView\.dataset\.feedback = ''; computerShot\.stop\(\); table\.cancelShot\(\); showMatch\(state\); return; \}/);
  assert.match(computer, /table\.previewShot\(shot\); show\('Computer ist am Zug und richtet den Kö aus …'\)/);
  assert.match(computer, /show\('Computer stößt …'\); table\.playShot\(shot\); update\(\);/);
  assert.match(computer, /return \{ start: start, stop: stop, finish:/);
});

test('lädt den bestätigten eigenen Stoß nicht noch einmal auf den Tisch', () => {
  const source = client('game-shell.js');
  assert.match(source, /var ownShotIds = \{\}/);
  assert.match(source, /ownShotIds\[data\.clientShotId\] = true/);
  assert.match(source, /own = !!\(shot\.clientShotId && ownShotIds\[shot\.clientShotId\]\)/);
  assert.match(source, /if \(own\) \{ delete ownShotIds\[shot\.clientShotId\]; \}/);
  assert.match(source, /if \(!accepted && !own\) \{ if \(shot\.board\) \{ table\.loadBoard\(shot\.board, true\); \} table\.playShot\(shot\); \}/);
});

test('gibt beim bestätigten Aufgeben sofort sichtbare Rückmeldung und sperrt weitere Eingaben', () => {
  const source = client('game-shell.js'), resign = client('pool-resign.js'), labels = client('pool-group-labels.js');
  const page = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'games', 'billiard', 'index.html'), 'utf8');
  assert.match(page, /app\/pool\/pool-resign\.js/);
  assert.match(page, /app\/pool\/pool-computer-shot\.js/);
  assert.match(page, /app\/pool\/pool-group-labels\.js/);
  assert.match(source, /resign\.disabled = !match \|\| match\.phase !== 'active' \|\| feedback\.isActive\(\) \|\| poolResign && poolResign\.isPending\(\);/);
  assert.match(source, /HogPoolResign\.attach\(resign, HogMatchTransport\.resign, updateControls, showStatus\)/);
  assert.match(resign, /if \(!send\(\)\) \{ show\('Aufgeben konnte nicht gesendet werden\.'\); return; \}/);
  assert.match(resign, /pending = true;\s*show\('Partie wird aufgegeben …'\);\s*update\(\);/);
  assert.match(labels, /window\.HogPoolGroupLabels = \{ name: name \}/);
});
