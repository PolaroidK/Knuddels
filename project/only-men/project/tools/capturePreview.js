// Erzeugt die Vorschau für UEBERBLICK.md aus dem gebauten Client und ausschließlich künstlichen Profilen.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const { createHarness } = require('../tests/hilfen/plattform');
const { areaPaths } = require('../../../tools/testing/paths.cjs');
const { repositoryRoot: REPOSITORY, buildRoot: BUILD, distRoot: DIST } = areaPaths('only-men');
const root = path.join(DIST, 'www');
const output = path.join(BUILD, 'readme-preview/onlymen-entdecken-beispieldaten.png');
const entries = fs.readdirSync(root).filter(name => /^only-men\.r[a-f0-9]+\.html$/.test(name));
assert.equal(entries.length, 1, 'Genau ein gebauter Entdecken-Einstieg wird benötigt.');
const h = createHarness();
const samples = [
  { id: 1, alias: 'Alex', about: 'Mag kleine Cafés, gute Bücher und Spaziergänge am Wasser.', vibe: 'Vers', ageMin: 28, ageMax: 42 },
  { id: 2, alias: 'Jonas', about: 'Für einen Museumsbesuch oder einen ruhigen Abend mit Musik.', vibe: 'Egal', ageMin: 30, ageMax: 45 },
  { id: 3, alias: 'Robin', about: 'Freue mich auf freundliche Nachrichten und gemeinsame Ideen.', vibe: 'Top', ageMin: 25, ageMax: 39 }
];
const users = samples.map(sample => h.user(sample.id, { age: 34 }));
users.forEach((user, index) => h.seedProfile(user, { ...samples[index], showPhoto: false }));
h.start(); h.receive(users[0], 'openLounge'); h.receive(users[0], 'refreshProfiles');
const packets = h.events.filter(event => event.type === 'profilesUpdated').map(event => event.data);
const server = http.createServer((request, response) => {
  let target;
  try { target = path.resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname)); }
  catch { response.writeHead(400); response.end(); return; }
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    response.writeHead(404); response.end(); return;
  }
  response.setHeader('Content-Type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png' }[path.extname(target)] || 'application/octet-stream');
  response.end(fs.readFileSync(target));
});

(async () => {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 760, height: 780 }, deviceScaleFactor: 1,
      locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await context.addInitScript(({ packets }) => {
      const listeners = {};
      window.Client = {
        pageData: { userId: 1, profiles: [] },
        addEventListener(type, callback) { listeners[type] = callback; },
        sendEvent(type) {
          if (type === 'refreshProfiles') packets.forEach((data, index) =>
            setTimeout(() => listeners.profilesUpdated({ data }), 30 * (index + 1)));
        },
        close() {}
      };
    }, { packets });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push('HTTP ' + response.status()); });
    await page.goto('http://127.0.0.1:' + server.address().port + '/' + entries[0]);
    await page.locator('.card').nth(1).waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('.card').count(), 2);
    assert.equal(await page.locator('body').evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    assert.deepEqual(errors, []);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    await page.screenshot({ path: output, animations: 'disabled' });
    console.log('Vorschau geprüft und erzeugt: ' + path.relative(REPOSITORY, output).split(path.sep).join('/'));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
