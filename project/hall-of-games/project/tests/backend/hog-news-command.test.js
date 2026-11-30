const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { readPlayerNewsSource } = require('../support/player-news');
function loadNews(context) {
  vm.runInNewContext(readPlayerNewsSource('backend/core/HogPlayerNews.js'), context);
  vm.runInNewContext(readPlayerNewsSource('backend/core/HogNewsCommand.js'), context);
}

test('sendet die vollständige, aktuelle News-Chronik ausschließlich an den anfragenden Nutzer', () => {
  const messages = [], context = { HOG: { core: {} } };
  loadNews(context);
  context.HOG.core.createNewsCommand((user, text) => messages.push({ user, text }))({ id: 'alex' });
  assert.equal(messages.length, 1); assert.equal(messages[0].user.id, 'alex'); assert.match(messages[0].text, /vollständige Update-News/); assert.match(messages[0].text, /Knuddelrennen ist da/); assert.match(messages[0].text, /Knuddelleiter ist da/);
});

test('reserviert ausschließlich /new für die private News-Chronik', () => {
  const composition = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogApplicationComposition.js'), 'utf8');
  assert.match(composition, /app\.chatCommands\.new = newsCommand/); assert.doesNotMatch(composition, /app\.chatCommands\.news = newsCommand/);
});

test('führt jede aktuelle Menü-News mit demselben Datum auch in der privaten Chronik', () => {
  const context = { window: {}, HOG: { core: {} } }, messages = [];
  vm.runInNewContext(readPlayerNewsSource('client/app/menu-news-current.js'), context);
  loadNews(context);
  context.HOG.core.createNewsCommand((user, text) => messages.push(text))({ id: 'alex' });
  assert.equal(messages.length, 1);
  context.window.HogMenuNewsCurrent.forEach(entry => {
    assert.ok(messages[0].includes(entry.date + ' · ' + entry.title), entry.title);
  });
});
