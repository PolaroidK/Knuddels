// Stufe 1: Die mit der App ausgelieferten Schriftlizenzen sind unveränderte Kopien der Lizenztexte unter licenses/.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const area = path.resolve(__dirname, '../../..');
const fonts = path.join(area, 'userapp/app/www/fonts');
const licenses = path.join(area, 'licenses');

test('jede ausgelieferte OFL-Kopie gleicht ihrem Lizenztext unter licenses/ und umgekehrt', () => {
  const shipped = fs.readdirSync(fonts).filter(name => name.endsWith('-OFL.txt')).sort();
  assert.deepEqual(fs.readdirSync(licenses).sort(), shipped);
  for (const name of shipped) {
    assert.ok(fs.readFileSync(path.join(fonts, name)).equals(fs.readFileSync(path.join(licenses, name))), name + ' weicht von licenses/' + name + ' ab');
  }
});
