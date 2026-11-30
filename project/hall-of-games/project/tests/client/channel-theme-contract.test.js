const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const client = path.resolve(__dirname, '..', '..', 'src', 'client');
function source(file) { return fs.readFileSync(path.join(client, file), 'utf8'); }

test('alle sichtbaren HOG-Ansichten laden die gemeinsame Channel-Themekomponente', () => {
  assert.match(source('app/channel-theme.js'), /window\.HogChannelTheme/);
  assert.match(source('games-hub.html'), /src="app\/channel-theme\.js"/);
  assert.match(source('lobby.html'), /src="app\/channel-theme\.js"/);
  assert.match(source('lobby-panel.html'), /src="app\/channel-theme\.js"/);
  assert.match(source('result-announcements.html'), /src="app\/channel-theme\.js"/);
  assert.match(source('games/billiard/index.html'), /src="\.\.\/\.\.\/app\/channel-theme\.js"/);
  assert.match(source('games/four-knuddel/index.html'), /src="\.\.\/\.\.\/app\/channel-theme\.js"/);
  assert.match(source('games/knuddelcode/index.html'), /src="\.\.\/\.\.\/app\/channel-theme\.js"/);
});

test('die Themekomponente übernimmt Kanalgrund und -akzent, aber schützt Apptexte durch eine feste Kontrastpalette', () => {
  const theme = source('app/channel-theme.js');
  assert.match(theme, /--channel-source-ground', channelGround/);
  assert.match(theme, /--channel-source-ink', channelInk/);
  assert.match(theme, /ground: '#080e14'/);
  assert.match(theme, /ink: '#f5f1ff'/);
  assert.match(theme, /muted: '#c9c1d8'/);
  assert.match(theme, /surface: '#111827'/);
  assert.match(theme, /accent: '#9a76b2'/);
  assert.match(theme, /hover: '#b694ca'/);
});

test('die gemeinsame Themekomponente blendet Scrollleisten aus, ohne Scrollbereiche zu entfernen', () => {
  const theme = source('app/channel-theme.js');
  assert.match(theme, /hog-scrollbars-hidden/);
  assert.match(theme, /scrollbar-width:none/);
  assert.match(theme, /::-webkit-scrollbar\{display:none/);
});
