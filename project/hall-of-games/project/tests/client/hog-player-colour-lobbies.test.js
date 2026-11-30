const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const games = path.resolve(__dirname, '..', '..', 'src', 'backend', 'games');

function lobbies(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const next = path.join(directory, entry.name);
    return entry.isDirectory() ? lobbies(next) : entry.name.endsWith('Lobby.js') ? [next] : [];
  });
}

test('jede Lobby bezieht Spielerfarben aus der zentralen Farbdefinition', () => {
  const files = lobbies(games).map((file) => [file, fs.readFileSync(file, 'utf8')]);
  const users = files.filter(([, source]) => source.includes('playerColours.option'));
  assert.equal(users.length, 18);
  files.forEach(([file, source]) => {
    assert.doesNotMatch(source, /id: 'colour'/, file + ' definiert eine lokale Spielerfarbe.');
  });
  users.forEach(([file, source]) => {
    assert.match(source, /playerColours\.option/, file + ' umgeht die zentrale Farboption.');
  });
});
