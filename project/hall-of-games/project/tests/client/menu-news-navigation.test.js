const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage, createElement } = require('../support/client-dom');
const { readPlayerNewsSource } = require('../support/player-news');
const client = path.resolve(__dirname, '../../src/client');
const read = (file) => readPlayerNewsSource('client/' + file);

function menu(area) {
  const document = parsePage(read('menu.html')), sent = [], events = {};
  document.createElement = (tag) => {
    const node = createElement(tag), matches = node.matches;
    node.focus = () => { document.activeElement = node; };
    node.matches = (selector) => selector === 'input:checked' ? node.tagName === 'input' && node.checked : matches(selector);
    return node;
  };
  const query = document.querySelector;
  document.querySelector = (selector) => selector === '.hog-menu > header' ? document.querySelector('.hog-menu').querySelector('header') : query(selector);
  const header = document.querySelector('.hog-menu > header');
  header.insertAdjacentElement = (position, node) => header.parentNode.insertBefore(node, header.parentNode.children[1]);
  const context = { document, Client: { pageData: { initialMenuState: { area, settings: { newsletter: true, newsletterTopics: ['games'] } } } }, HogIcons: { create: () => createElement('span') }, HogClientTransport: { listen: (type, listener) => { events[type] = listener; } }, HogMenuTransport: { send: (type, data) => sent.push({ type, data }), on: (listener) => { events.state = listener; } } };
  context.window = context;
  vm.createContext(context);
  for (const file of ['menu-news-current.js', 'menu-news.js', 'menu-newsletter.js', 'menu-view.js']) { vm.runInContext(read('app/' + file), context, { filename: file }); }
  return { document, sent, events, content: document.getElementById('menu-content') };
}

test('wechselt ohne zusätzliche Überschrift zwischen Meldungen und Newsletter und speichert das Abo', () => {
  const { document, content, sent, events } = menu('news');
  assert.equal(document.getElementById('menu-area-title').hidden, true);
  assert.equal(content.querySelectorAll('h2').length, 0);
  assert.equal(content.querySelectorAll('.news-story').length, 2);
  assert.equal(content.querySelector('[data-news-area="news"]').getAttribute('aria-pressed'), 'true');
  content.querySelector('[data-news-area="newsletter"]').dispatch('click');
  assert.equal(document.getElementById('menu-area-title').hidden, true);
  assert.equal(content.querySelectorAll('h2').length, 0);
  assert.equal(content.querySelectorAll('.news-story').length, 0);
  assert.equal(content.querySelectorAll('.newsletter-topic').length, 4);
  assert.equal(document.activeElement, content.querySelector('[data-news-area="newsletter"]'));
  content.querySelector('.newsletter-save').dispatch('click');
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [{ type: 'hog:menu:newsletter', data: { newsletter: true, topics: ['games'] } }]);
  events.state({ area: 'newsletter', settings: { newsletter: true, newsletterTopics: ['games'] }, message: 'Newsletter-Einstellungen gespeichert.' });
  assert.equal(document.getElementById('menu-message').hidden, false);
  assert.equal(content.querySelector('[data-news-area="newsletter"]').getAttribute('aria-pressed'), 'true');
  content.querySelector('[data-news-area="news"]').dispatch('click');
  assert.equal(content.querySelectorAll('.news-story').length, 2);
  assert.equal(document.getElementById('menu-message').textContent, '');
  assert.equal(sent.length, 1, 'Der Wechsel der News-Reiter benötigt keinen Serverabruf.');
});

test('öffnet den Newsletter direkt im gemeinsamen News-Bereich und erlaubt die Abmeldung', () => {
  const { document, content, sent } = menu('newsletter');
  assert.equal(document.getElementById('menu-area-title').hidden, true);
  const toggle = content.querySelector('[aria-label="Newsletter erhalten"]');
  toggle.checked = false; toggle.dispatch('change');
  assert.ok(content.querySelectorAll('.newsletter-topic').every((topic) => topic.querySelector('input').disabled));
  content.querySelector('.newsletter-save').dispatch('click');
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0])), { type: 'hog:menu:newsletter', data: { newsletter: false, topics: [] } });
});

test('zeigt das neue Katalogspiel auch ohne Newsletter-Abo als aktuelle Neuigkeit', () => {
  const { content, events } = menu('news');
  events.state({ area: 'news', settings: { newsletter: false, newsletterTopics: [] }, message: '' });
  const latest = content.querySelector('.news-story');
  assert.equal(latest.querySelector('h3').textContent, 'Domino ist da');
  assert.equal(latest.querySelector('time').dateTime, '2026-11-03');
  assert.match(latest.textContent, /Dominosteine/);
  const previous = content.querySelectorAll('.news-story')[1];
  assert.match(previous.textContent, /Streckenwürfel|Streckennetz/);
  assert.equal(content.querySelectorAll('.news-story').length, 2);
});

test('führt alle sechs Kopfaktionen über dieselbe Navigation und schließt das kompakte Menü', () => {
  const document = parsePage(read('games-hub.html')), sent = [], context = { document, innerWidth: 390, addEventListener() {} };
  context.window = context; vm.runInNewContext(read('app/games-navigation.js'), context);
  context.HogGamesNavigation.install((type, data) => sent.push({ type, data }));
  const panel = document.getElementById('games-secondary');
  for (const button of panel.querySelectorAll('button')) {
    button.focus = () => {};
  }
  for (const button of panel.querySelectorAll('[data-menu-area]')) {
    document.getElementById('games-more-toggle').dispatch('click');
    assert.equal(panel.hidden, false); button.dispatch('click'); assert.equal(panel.hidden, true);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), ['news', 'season', 'leaderboard', 'player-help', 'settings', 'bug-report'].map((area) => ({ type: 'hog:menu:open', data: { area } })));
});
