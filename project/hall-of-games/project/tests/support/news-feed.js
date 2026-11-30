const assert = require('node:assert/strict');

function assertPlayerNews(feed) {
  assert.ok(Array.isArray(feed) && feed.length > 0, 'Aktuelle Spieler-News fehlen.');
  let count = 0, previousDate = Infinity;
  feed.forEach((story) => {
    assert.ok(typeof story.title === 'string' && story.title.trim(), 'News-Titel fehlt.');
    assert.match(story.date, /^\d{2}\.\d{2}\.\d{4}$/, 'News-Datum fehlt.');
    const [day, month, year] = story.date.split('.').map(Number), date = Date.UTC(year, month - 1, day), parsed = new Date(date);
    assert.equal(parsed.getUTCDate(), day, 'Ungültiges News-Datum.');
    assert.equal(parsed.getUTCMonth(), month - 1, 'Ungültiges News-Datum.');
    assert.ok(date <= previousDate, 'Neueste Spieler-News müssen zuerst stehen.'); previousDate = date;
    assert.ok(Array.isArray(story.items) && story.items.length > 0, 'Spielernutzen fehlt.');
    count += story.items.length;
    story.items.forEach((item) => {
      assert.ok(typeof item.title === 'string' && item.title.trim() && typeof item.text === 'string' && item.text.trim(), 'Spielernutzen fehlt.');
      assert.doesNotMatch(story.title + ' ' + item.title + ' ' + item.text, /\b(?:Build|Deployment|Refactoring|FTP|CI|JSON|Bugpostfach|Auszahlung|Verwaltung)\b/i, 'Interne Themen gehören nicht in Spieler-News.');
    });
  });
  assert.ok(count <= 5, 'Höchstens fünf einzelne aktuelle Spieler-News erlauben.');
}

module.exports = { assertPlayerNews };
