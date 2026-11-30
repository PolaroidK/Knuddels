const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('öffnet Rangliste als Popup und nummeriert Einträge nicht doppelt', () => {
  const root = path.resolve(__dirname, '..', '..');
  const panelContent = fs.readFileSync(path.join(root, 'src', 'backend', 'core', 'HogLobbyPanelContent.js'), 'utf8');
  const view = fs.readFileSync(path.join(root, 'src', 'client', 'app', 'lobby-view.js'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'src', 'client', 'app', 'lobby-panel.js'), 'utf8');

  assert.match(panelContent, /AppContent\.popupContent\(HOG\.core\.htmlFile\('lobby-panel\.html'/);
  assert.match(view, /request\('panel', \{ panel: panel \}\)/);
  assert.doesNotMatch(panel, /\(index \+ 1\) \+ '\. '/);
});
