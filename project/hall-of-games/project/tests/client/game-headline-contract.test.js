const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('zeigt über Spielüberschriften keine dekorativen Regel- oder Werbezeilen', () => {
  const games = path.resolve(__dirname, '..', '..', 'src', 'client', 'games');
  fs.readdirSync(games).forEach((game) => {
    const page = path.join(games, game, 'index.html');
    if (!fs.existsSync(page)) { return; }
    const markup = fs.readFileSync(page, 'utf8');
    assert.doesNotMatch(markup, /<p class="(?:eyebrow|dame-kicker)">/,
      game + ' darf keine dekorative Zeile über der Spielüberschrift ausgeben.');
  });
});
