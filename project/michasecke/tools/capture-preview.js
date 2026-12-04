// Gebauter Client mit echter AppRunner-Verbindung und isolierten Beispieldaten.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');
const { chromium } = require('playwright');
// Gemeinsame Ablageorte und sicheres Löschen unter build/michasecke/ (project/tools/testing/paths.cjs),
// gemeinsame Emulator-Laufzeit über project/tools/userapp-paths.cjs.
const { areaPaths, removeBuildPath } = require('../../tools/testing/paths.cjs');
const { emulatorRoot } = require('../../tools/userapp-paths.cjs');
const { buildRoot, distRoot, repositoryRoot } = areaPaths('michasecke');
const { AppRunner } = require(path.join(emulatorRoot, 'runtime', 'appRunner'));
const fixedTime = Date.parse('2026-11-14T10:00:00Z');
const output = path.join(buildRoot, 'preview-capture/wohnzimmer-vorschau.png');
const client = path.join(distRoot, 'www'), nick = 'BeispielGast';

(async () => {
  fs.mkdirSync(buildRoot, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(buildRoot, 'preview-fixture-'));
  const runner = new AppRunner(distRoot, { appName: 'Michasecke', appVersion: '1.1', channelName: 'michasecke' }, { persistenceRoot: temporary });
  const views = [], events = [], errors = [];
  runner.setEventHandler(new Proxy({}, { get: (_, event) => (...args) => {
    if (event === 'onLog' && args[0] === 'error') errors.push(args[1]);
    if (event === 'onAppContentShow') views.push({ nick: args[0], session: args[1], data: args[3], height: args[6] });
    if (event === 'onSessionEvent') events.push({ session: args[1], type: args[2], data: JSON.parse(JSON.stringify(args[3])) });
  } }));
  const server = http.createServer((request, response) => {
    let file;
    try { file = path.resolve(client, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname)); }
    catch { response.writeHead(400); response.end(); return; }
    if (request.url === '/favicon.ico') { response.writeHead(204); response.end(); return; }
    if (!file.startsWith(client + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404); response.end(); return; }
    response.setHeader('Content-Type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.wav': 'audio/wav' }[path.extname(file)] || 'application/octet-stream');
    response.end(fs.readFileSync(file));
  });
  let browser;
  try {
    runner.start();
    vm.runInContext('Date = class extends Date { constructor(...args) { super(...(args.length ? args : [' + fixedTime + '])); } static now() { return ' + fixedTime + '; } };', runner.vmContext);
    runner.userJoin(nick, 'Male', 30, {}, 'Web', false);
    const header = views.filter(view => view.nick === nick).at(-1);
    assert.equal(header.height, 340);
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 1100, height: header.height }, deviceScaleFactor: 1, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await context.exposeBinding('sendToAppRunner', (_, type, data) => {
      const before = events.length;
      runner.handleClientEvent(nick, header.session, type, data);
      return events.slice(before).filter(event => event.session === header.session);
    });
    await context.addInitScript(({ pageData, time }) => {
      const listeners = {};
      window.Date = class extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } };
      window.Client = { pageData, addEventListener(type, callback) { (listeners[type] ||= []).push(callback); },
        sendEvent(type, data) { window.sendToAppRunner(type, data).then(events => events.forEach(event => (listeners[event.type] || []).forEach(callback => callback({ data: event.data })))); }, close() {} };
    }, { pageData: JSON.parse(JSON.stringify(header.data)), time: fixedTime });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push('HTTP ' + response.status()); });
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
    await page.locator('[data-living-action="coffee"]').click();
    await page.waitForFunction(() => document.getElementById('roomActionCount').textContent === '1 Aktionen heute');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
    assert.equal(await page.locator('#welcomeNick').textContent(), nick);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    await page.screenshot({ path: output, animations: 'disabled' });
    console.log('Geprüfte echte Vorschau: ' + path.relative(repositoryRoot, output));
  } finally {
    if (browser) await browser.close();
    if (server.listening) await new Promise(resolve => server.close(resolve));
    runner.shutdown(); removeBuildPath('michasecke', temporary);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
