// Prüft einmalige redaktionelle Angaben und bereitet beide News-Ansichten vor.
const fs = require('node:fs');
const path = require('node:path');

function dateValue(value) {
  if (!/^\d{2}\.\d{2}\.\d{4}$/.test(value || '')) { throw new Error('Spieler-News benötigen ein Datum im Format TT.MM.JJJJ.'); }
  const [day, month, year] = value.split('.').map(Number), stamp = Date.UTC(year, month - 1, day), date = new Date(stamp);
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1 || date.getUTCFullYear() !== year) { throw new Error('Ungültiges Spieler-News-Datum: ' + value); }
  return stamp;
}

function validateStory(story) {
  dateValue(story.date);
  if (!['NEU', 'UPDATE'].includes(story.badge) || typeof story.title !== 'string' || !story.title.trim() || !Array.isArray(story.items) || !story.items.length) {
    throw new Error('Spieler-News benötigen Titel, Kennzeichnung und Spielernutzen.');
  }
  const texts = [story.title];
  story.items.forEach(item => {
    if (!item || !item.title || !item.text || !['game', 'feature'].includes(item.tone) || !item.tag) { throw new Error('Spielernutzen fehlt: ' + story.title); }
    texts.push(item.title, item.text);
  });
  if (story.newsletter && (typeof story.newsletter !== 'string' || story.newsletter.length > 360)) { throw new Error('Spielvorstellungen dürfen höchstens 360 Zeichen haben: ' + story.title); }
  texts.push(story.newsletter || '');
  if (/\b(?:Build|Deployment|Refactoring|FTP|CI|JSON|Bugpostfach|Auszahlung|Verwaltung)\b/i.test(texts.join(' '))) { throw new Error('Interne Themen gehören nicht in Spieler-News: ' + story.title); }
}

function compilePlayerNews(packages, config) {
  const legacy = new Set(config.legacyPackages || []), releases = config.releases || [], updates = config.updates || [];
  const announcements = new Map();
  releases.forEach(story => {
    if (!story.gameId || story.gameId === 'shared' || !packages[story.gameId] || announcements.has(story.gameId)) { throw new Error('Unbekannte oder doppelte Spielankündigung: ' + story.gameId); }
    validateStory(story); announcements.set(story.gameId, story);
  });
  Object.keys(packages).filter(id => id !== 'shared' && !legacy.has(id)).forEach(id => {
    const story = announcements.get(id);
    if (!story || !story.newsletter || story.newsletter.trim().length < 80) {
      throw new Error('Neues Spiel ' + id + ': Ankündigung mit Datum, Spielernutzen und ausführlicher Newsletter-Vorstellung in project/config/player-news.js fehlt.');
    }
  });
  updates.forEach(validateStory);
  const ordered = releases.concat(updates).map((story, index) => ({ story, index }));
  ordered.sort((a, b) => dateValue(b.story.date) - dateValue(a.story.date) || a.index - b.index);
  const entries = ordered.map(({ story }) => ({ gameId: story.gameId || '', date: story.date, title: story.title,
    text: story.items.map(item => item.title + ': ' + item.text).join('\n'),
    newsletter: story.newsletter || story.items.map(item => item.text).join(' ') }));
  let count = 0;
  const current = [];
  for (const { story } of ordered) {
    if (count + story.items.length > 5) { break; }
    current.push({ badge: story.badge, title: story.title, date: story.date, items: story.items }); count += story.items.length;
  }
  return { current, entries };
}

function preparePlayerNews(root, packages) {
  const configFile = path.join(root, 'project/config/player-news.js');
  if (!fs.existsSync(configFile)) {
    if (fs.existsSync(path.join(root, 'project/src/backend/core/HogPlayerNews.js'))) { throw new Error('Redaktionelle Spieler-News fehlen: project/config/player-news.js'); }
    return new Map();
  }
  delete require.cache[require.resolve(configFile)];
  const feed = compilePlayerNews(packages, require(configFile)), prepared = new Map();
  [['client/app/menu-news-current.js', 'HOG_CURRENT_NEWS', feed.current], ['backend/core/HogPlayerNews.js', 'HOG_PLAYER_NEWS', feed.entries]].forEach(([file, marker, data]) => {
    const source = path.join(root, 'project/src', file), template = fs.readFileSync(source, 'utf8');
    const token = '/* ' + marker + ' */ []';
    if (!template.includes(token)) { throw new Error('News-Buildvertrag fehlt: ' + file); }
    prepared.set(source, Buffer.from(template.replace(token, JSON.stringify(data, null, 2))));
  });
  return prepared;
}

module.exports = { compilePlayerNews, preparePlayerNews };
