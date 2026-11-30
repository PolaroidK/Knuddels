const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { assertPlayerNews } = require('../support/news-feed');
const { readPlayerNewsSource } = require('../support/player-news');

const client = path.resolve(__dirname, '..', '..', 'src', 'client');
const backend = path.resolve(__dirname, '..', '..', 'src', 'backend');

test('liefert HOG-Icons als zugängliche, channelfarbene PNG-Masken und lädt sie in allen HOG-Ansichten', () => {
  const icons = fs.readFileSync(path.join(client, 'app', 'hog-icons.js'), 'utf8');
  const css = fs.readFileSync(path.join(client, 'styles', 'hog-icons.css'), 'utf8');
  assert.match(icons, /document\.createElement\('span'\)/); assert.match(icons, /'aria-hidden', 'true'/);
  ['settings', 'newsletter', 'leaderboard', 'bug-report', 'news', 'info', 'menu', 'favourite', 'favourite-filled', 'close', 'back', 'game-fallback', 'billiard', 'four-knuddel'].forEach((name) => assert.ok(icons.includes("'" + name + "'")));
  ['games-hub.html', 'lobby.html', 'menu.html'].forEach((file) => {
    const html = fs.readFileSync(path.join(client, file), 'utf8');
    assert.ok(html.indexOf('app/channel-theme.js') < html.indexOf('app/hog-icons.js'));
    assert.match(html, /styles\/hog-icons\.css/);
  });
  const menuHtml = fs.readFileSync(path.join(client, 'menu.html'), 'utf8'); assert.equal((menuHtml.match(/<img class="menu-brand-emblem"/g) || []).length, 2); assert.equal((menuHtml.match(/width="40" height="40"/g) || []).length, 2); assert.match(menuHtml, /\.menu-brand-emblem\{width:40px;height:40px/); assert.match(menuHtml, /\.hog-menu h1\{[^}]*font-size:24px/);
  assert.match(fs.readFileSync(path.join(client, 'styles', 'overlay-frame.css'), 'utf8'), /\.hog-menu h2\{font-size:18px;font-weight:800/);
  assert.match(css, /background:currentColor/); assert.match(css, /mask-image:url/); assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
  ['settings', 'newsletter', 'leaderboard', 'bug-report', 'news', 'info', 'menu', 'favourite', 'favourite-filled', 'close', 'back', 'game-fallback', 'billiard', 'four-knuddel'].forEach((name) => assert.equal(fs.existsSync(path.join(client, 'assets', 'icons', name + '.png')), true));
  assert.doesNotMatch(icons, /createElementNS|<svg|legacyGameIcon/);
  ['games-hub.html', 'lobby.html'].forEach((file) => assert.doesNotMatch(fs.readFileSync(path.join(client, file), 'utf8'), /[⚙📊✉🆕☰★☆‹×🎱🔴]/));
});

test('deckt alle im Katalog und in den Lobby-Konfigurationen verwendeten Icon-Kennungen ab', () => {
  const icons = fs.readFileSync(path.join(client, 'app', 'hog-icons.js'), 'utf8');
  [path.join(backend, 'core', 'HogGameCatalog.js'), path.join(backend, 'shared', 'pool', 'ui', 'HogPoolLobby.js'), path.join(backend, 'games', 'four-knuddel', 'ui', 'HogFourKnuddelLobby.js')].forEach((file) => {
    const matches = fs.readFileSync(file, 'utf8').match(/icon:\s*'([^']+)'/g) || [];
    matches.forEach((match) => assert.ok(icons.includes("'" + match.match(/'([^']+)'/)[1] + "'") || icons.includes(match.match(/'([^']+)'/)[1] + ':')));
  });
});

test('öffnet eigene Menüinhalte und bündelt Newsletter unter News', () => {
  const html = fs.readFileSync(path.join(client, 'games-hub.html'), 'utf8');
  ['settings', 'leaderboard', 'news', 'bug-report'].forEach((area) => assert.match(html, new RegExp('data-menu-area="' + area + '"')));
  assert.doesNotMatch(html, /data-menu-area="newsletter"/); assert.match(fs.readFileSync(path.join(client, 'app', 'menu-newsletter.js'), 'utf8'), /hog:menu:newsletter/);
  assert.doesNotMatch(html, /updates-panel/);
  ['menu-settings.js', 'menu-leaderboard.js', 'menu-bug-report.js', 'menu-news.js', 'menu-newsletter.js'].forEach((file) => assert.match(fs.readFileSync(path.join(client, 'menu.html'), 'utf8'), new RegExp(file)));
  assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /slice\(0, 5\)/);
  assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /menu-leaderboard/); assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /leaderboard-empty/); assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /leaderboard-game-select/); assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /Spiel auswählen/); assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /menu-leaderboard\.css/);
  assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /playedGames/); assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /Nick eingeben und „Anzeigen“ wählen/); assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /Anderen Nick prüfen/); assert.match(fs.readFileSync(path.join(client, 'app', 'menu-leaderboard.js'), 'utf8'), /Meine Erfolge anzeigen/);
  assert.doesNotMatch(fs.readFileSync(path.join(client, 'menu.html'), 'utf8').replace(/<style>[\s\S]*?<\/style>/, ''), /data-menu-view|menu-tabs/);
  assert.doesNotMatch(fs.readFileSync(path.join(client, 'app', 'menu-view.js'), 'utf8'), /data-menu-view|menuView === 'leaderboard'/);
});

test('schaltet geöffnete Menübereiche lokal um', () => {
  const view = fs.readFileSync(path.join(client, 'app', 'menu-view.js'), 'utf8');
  const html = fs.readFileSync(path.join(client, 'menu.html'), 'utf8');
  assert.match(view, /hog:menu:view/); assert.match(view, /data\.message = ''/); assert.match(view, /function updateFixedTitle\(area\)/); assert.match(view, /fixedTitle\.hidden = area !== 'bug-report';/); assert.match(view, /message\.hidden = \(area === 'bug-report' \|\| isNewsArea\(area\)\)/); assert.match(view, /if \(area !== 'bug-report' && !isNewsArea\(area\)\)/); assert.match(view, /page\.initialMenuState/); assert.match(html, /--channel-ground:#080e14/); assert.match(html, /html,body\{[^}]*background:#080e14/);
});

test('hält das Bugmelde-Textfeld beim Schreiben vollständig in der sichtbaren Breite', () => {
  const report = fs.readFileSync(path.join(client, 'app', 'menu-bug-report.js'), 'utf8');
  const css = fs.readFileSync(path.join(client, 'styles', 'menu-bug-report.css'), 'utf8');
  assert.match(report, /menu-bug-report\.css/); assert.match(report, /className = 'bug-report-input'/); assert.match(report, /input\.rows = 9/); assert.match(report, /input\.wrap = 'soft'/); assert.match(report, /Fehlerbeschreibung \*/); assert.match(report, /Screenshot oder Foto \(optional\)/); assert.match(report, /Bitte beschreibe den Fehler/); assert.match(report, /Foto auswählen/); assert.match(report, /Foto ausgewählt/); assert.match(report, /Kein Foto ausgewählt/); assert.doesNotMatch(report, /Beschreibe den Fehler, damit wir ihn schnell beheben können/);
  assert.match(css, /#menu-content\.menu-bug-report\{[^}]*align-items:center;[^}]*padding-bottom:0;[^}]*overflow-x:hidden/); assert.match(css, /#menu-area-title\.menu-fixed-area-title\{[^}]*margin:8px 0 6px;[^}]*text-align:center/);
  assert.match(css, /\.bug-report-input\{[^}]*min-width:0;[^}]*max-width:100%;[^}]*width:100%;[^}]*box-sizing:border-box;[^}]*overflow-x:hidden/);
  assert.match(css, /\.bug-report-form\{[^}]*width:min\(100%,560px\);[^}]*border-radius:10px/); assert.match(css, /\.bug-report-input\{[^}]*height:152px/); assert.doesNotMatch(css, /bug-report-intro/);
  assert.match(css, /\.bug-report-image-button\{[^}]*border-color:var\(--channel-accent\)/);
});

test('zeigt Updates als wenige spielnahe Entdeckungskarten und übernimmt die Schrift auch für Bedienelemente', () => {
  const news = fs.readFileSync(path.join(client, 'app', 'menu-news.js'), 'utf8');
  const newsCurrent = readPlayerNewsSource('client/app/menu-news-current.js');
  const newsContext = { window: {} };
  const menuHtml = fs.readFileSync(path.join(client, 'menu.html'), 'utf8');
  const newsCss = fs.readFileSync(path.join(client, 'styles', 'menu-news.css'), 'utf8');
  vm.runInNewContext(newsCurrent, newsContext);
  assert.match(news, /createElement\('article'\)/); assert.match(news, /menu-news\.css/); assert.match(news, /news-story/); assert.match(news, /news-feed/); assert.match(news, /Aktuell · /); assert.match(news, /slice\(0, 2\)/); assert.match(news, /renderArchiveHint/); assert.match(news, /\/new/); assert.match(news, /index === 0/);
  assert.doesNotMatch(newsCurrent, /Polaroid|Team-PC|Cloud-Adresse|JSON|Bugpostfach|Saison · Unterstützung/); assert.match(newsCss, /\.news-story\.is-latest\s*\{/); assert.match(newsCss, /\.news-story-status\s*\{/); assert.match(newsCss, /\.news-archive-hint\s*\{/); assert.doesNotMatch(news, /createElement\('details'\)|update-entry|update-day|Saisonwertung und persönliches Profil/);
  assert.match(menuHtml, /<style>/); assert.doesNotMatch(menuHtml, /styles\/menu\.css/); assert.match(menuHtml, /button,input,select,textarea\{font:inherit\}/); assert.match(menuHtml, /menu-brand\{[^}]*display:flex;[^}]*gap:10px/); assert.match(menuHtml, /menu-brand-emblem\{[^}]*filter:brightness/); assert.match(menuHtml, /menu-area-title\{[^}]*text-align:center/); assert.match(menuHtml, /leaderboard-empty\{[^}]*background-image:url\([^)]*hall-of-games-emblem-silver-v3/); assert.match(menuHtml, /leaderboard-empty\{[^}]*background-size:76px auto/); assert.match(menuHtml, /menu-news\{[^}]*overflow-y:auto/); assert.match(menuHtml, /font-family:Bahnschrift,"Segoe UI",Tahoma,sans-serif/); const leaderboardCss = fs.readFileSync(path.join(client, 'styles', 'menu-leaderboard.css'), 'utf8'); assert.match(leaderboardCss, /leaderboard-picker\{[^}]*width:min\(100%,360px\)/); assert.match(leaderboardCss, /leaderboard-game-select\{[^}]*min-height:44px;[^}]*font-size:16px/);
  ['styles/games-header.css', 'styles/lobby.css', 'styles/lobby-panel.css', 'styles/pool/game-shell.css', 'games/four-knuddel/styles/four-knuddel.css', 'games/knuddelmory/styles/knuddelmory.css'].forEach((style) => {
    const css = fs.readFileSync(path.join(client, style), 'utf8');
    if (style === 'styles/games-header.css' || style === 'styles/lobby.css') {
      const primitives = fs.readFileSync(path.join(client, 'styles/hog-interface.css'), 'utf8');
      assert.match(primitives, /font: var\(--interface-control-font\)/);
      assert.match(primitives, /--interface-control-font: 500 13px\/1\.4 var\(--interface-font\)/);
      assert.match(fs.readFileSync(path.join(client, style === 'styles/lobby.css' ? 'lobby.html' : 'games-hub.html'), 'utf8'), /styles\/hog-interface\.css/);
    }
    else { assert.match(css, /button\s*,?\s*input\s*,?\s*select\s*,?\s*textarea\s*\{\s*font\s*:\s*inherit/); }
  });
  assertPlayerNews(newsContext.window.HogMenuNewsCurrent);
});

test('erkennt eine sechste News, fehlenden Spielernutzen und interne Technikmeldungen', () => {
  const context = { window: {} };
  vm.runInNewContext(readPlayerNewsSource('client/app/menu-news-current.js'), context);
  const copy = () => JSON.parse(JSON.stringify(context.window.HogMenuNewsCurrent));
  const six = copy(); six.push(six[six.length - 1]);
  assert.throws(() => assertPlayerNews(six), /Höchstens fünf/);
  const empty = copy(); empty[0].items[0].text = '';
  assert.throws(() => assertPlayerNews(empty), /Spielernutzen fehlt/);
  const internal = copy(); internal[0].items[0].text = 'Der Build wurde auf eine neue CI umgestellt.';
  assert.throws(() => assertPlayerNews(internal), /Interne Themen/);
  const dated = copy(); dated[0].date = '31.02.2026';
  assert.throws(() => assertPlayerNews(dated), /Ungültiges News-Datum/);
  assertPlayerNews(copy().slice(0, 4));
});
