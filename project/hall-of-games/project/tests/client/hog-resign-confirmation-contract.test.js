const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const client = path.resolve(__dirname, '..', '..', 'src', 'client');
const games = ['billiard', 'nine-ball', 'snooker', 'speedball', 'four-knuddel', 'halma', 'knuddel-aergere-dich-nicht', 'knuddelcode', 'knuddelkaestchen', 'knuddelmory', 'knuddelmuehle', 'knuffeln', 'knuno', 'reversi'];

test('verwendet in jedem Spiel eine sichtbare Aufgeben-Bestätigung statt Browserdialogen', () => {
  const helper = fs.readFileSync(path.join(client, 'app', 'hog-resign-confirmation.js'), 'utf8');
  assert.match(helper, /Wirklich aufgeben\?/);
  assert.match(helper, /Abbrechen/);
  games.forEach((game) => {
    const page = fs.readFileSync(path.join(client, 'games', game, 'index.html'), 'utf8');
    assert.match(page, /hog-resign-confirmation\.js/, game + ' lädt die gemeinsame Bestätigung');
  });
  fs.readdirSync(path.join(client, 'games'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).forEach((entry) => {
    const app = path.join(client, 'games', entry.name, 'app');
    if (!fs.existsSync(app)) return;
    fs.readdirSync(app).filter((file) => file.endsWith('.js')).forEach((file) => {
      assert.doesNotMatch(fs.readFileSync(path.join(app, file), 'utf8'), /window\.confirm\s*\(/, entry.name + '/' + file + ' verwendet keinen Browserdialog');
    });
  });
});
