// Gemeinsame Hilfe der UserApp-Abnahme (Stufe 4) für hall-of-games, michasecke und only-men: startet die gemeinsame Emulator-Laufzeit mit dem gebauten FTP-Kandidaten des
// Bereichs und bedient ihre Channel-Oberfläche wie ein Nutzer in Microsoft Edge (Playwright, ohne Fenster).
// Erreichbar ist nur die Loopback-Adresse des Emulators; Laufzeitdaten liegen in einem eigenen Ordner unter
// build/<bereich>/test-temp/ und werden danach gelöscht.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createRequire } = require('node:module');
const { areaPaths, tempDir, removeBuildPath } = require('./testing/paths.cjs');
const { emulatorLaunch } = require('./userapp-start-emulator.cjs');

const TIMEOUT = 20000;

async function until(check, message, timeout = TIMEOUT) {
  const start = Date.now();
  while (!(await check())) {
    assert.ok(Date.now() - start < timeout, typeof message === 'function' ? message() : message);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

// appVersion des gebauten Stands; der Emulator zeigt sie im Kopf als „<App> v<Version>“.
function builtVersion(distRoot) {
  const config = fs.readFileSync(path.join(distRoot, 'app.config'), 'utf8');
  return config.match(/^appVersion\s*=\s*(\S+)/m)[1];
}

async function startChannel(t, area) {
  const { distRoot } = areaPaths(area);
  assert.ok(fs.existsSync(path.join(distRoot, 'main.js')), `Gebauter Stand fehlt: ${distRoot} (vorher npm run build).`);
  const launch = emulatorLaunch(area);
  const data = tempDir(area, { prefix: 'abnahme-' });
  const child = spawn(process.execPath, [launch.server, launch.app], {
    cwd: launch.cwd, windowsHide: true,
    env: { ...process.env, ...launch.env, EMULATOR_RUNTIME_DATA_ROOT: path.join(data, 'daten'), EMULATOR_REPORTS_DIR: path.join(data, 'berichte') },
  });
  let output = '', browser = null;
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  t.after(async () => {
    await browser?.close();
    if (child.exitCode === null) { child.kill(); await new Promise(resolve => child.once('exit', resolve)); }
    removeBuildPath(area, data);
  });
  await until(() => /Emulator-UI: http:\/\/127\.0\.0\.1:\d+/.test(output) || child.exitCode !== null, () => 'Emulator startet nicht:\n' + output);
  assert.equal(child.exitCode, null, 'Emulator hat sich beendet:\n' + output);
  const origin = output.match(/Emulator-UI: (http:\/\/127\.0\.0\.1:\d+)/)[1];
  // Playwright stammt aus dem npm-Paket des Bereichs.
  const { chromium } = createRequire(path.join(areaPaths(area).projectRoot, 'package.json'))('playwright');
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] });
  const errors = [];

  // Ein Nutzer betritt den Channel in einem eigenen Browserkontext; die Rollen entsprechen einem gewöhnlichen Mitglied.
  async function enter(nick, { ageVerified = false } = {}) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(`${nick}: ${error.message}`));
    await page.goto(origin);
    await page.locator('#nick-input').fill(nick);
    await page.locator('#app-manager-checkbox').uncheck();
    if (ageVerified) await page.locator('#age-verified-checkbox').check();
    await page.locator('#join-btn').click();
    return page;
  }

  // Die App-Ansicht (Headerbar, Overlay, Popup), die das gesuchte Element sichtbar enthält.
  async function view(page, selector) {
    let found = null;
    await until(async () => {
      for (const frame of page.frames()) {
        if (await frame.locator(selector).first().isVisible().catch(() => false)) { found = frame; return true; }
      }
      return false;
    }, `App-Ansicht mit ${selector} erscheint nicht.`);
    return found;
  }

  return { origin, errors, version: builtVersion(distRoot), enter, view, until };
}

module.exports = { startChannel };
