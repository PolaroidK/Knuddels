// Stufe 4: Abnahme im echten Browser (Edge). Der zentrale Emulator öffnet Radio- und Verwaltungsframe ohne externes Netz.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { tempDir } = require('../../../../../tools/testing/paths.cjs');
const { launchConfiguration } = require('../../tools/start-emulator.cjs');

const app = path.resolve(process.env.MISCHWERK_TEST_UPLOAD || path.join(__dirname, '../../app'));

async function until(predicate, timeout, message) {
  const start = Date.now();
  while (!(await predicate())) {
    assert.ok(Date.now() - start < timeout, message);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

test('Zentrale Emulatoroberfläche öffnet echte Radio- und Verwaltungsframes ohne externes Netz', async t => {
  const { chromium } = require('playwright');
  const directory = tempDir('mischwerk', { t, prefix: 'oberflaeche-' });
  const configuration = launchConfiguration({ ...process.env, EMULATOR_RUNTIME_DATA_ROOT: directory, EMULATOR_REPORTS_DIR: directory, MISCHWERK_TEST_UPLOAD: app });
  const child = spawn(configuration.executable, configuration.arguments, { ...configuration.options, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '', browser;
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { output += data; });
  t.after(async () => {
    await browser?.close();
    if (child.exitCode === null) { child.kill(); await new Promise(resolve => child.once('exit', resolve)); }
  });
  await until(() => /Emulator-UI: http:\/\/127\.0\.0\.1:\d+/.test(output), 15000, 'Emulator startet nicht:\n' + output);
  const origin = output.match(/Emulator-UI: (http:\/\/127\.0\.0\.1:\d+)/)[1];
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(origin);
  await page.locator('#nick-input').fill('Polaroid');
  await page.locator('#app-manager-checkbox').uncheck();
  await page.locator('#join-btn').click();
  async function frame(id) {
    let found = null;
    await until(async () => {
      for (const item of page.frames()) if (await item.locator('#' + id).count()) { found = item; return true; }
      return false;
    }, 15000, 'Native Appansicht fehlt: ' + id);
    await found.locator('html.mw-ready').waitFor();
    return found;
  }
  const radio = await frame('play-button');
  assert.equal(await radio.locator('#studio-tab').count(), 0);
  await page.locator('#chat-input').fill('/mw admin');
  await page.locator('#chat-input').press('Enter');
  const admin = await frame('team-panel');
  await admin.locator('#team-connection-tab').click();
  await admin.waitForFunction(() => document.getElementById('relay-status').textContent !== 'Status wird geladen …');
  assert.equal(await admin.locator('#migration-source').count(), 0, 'Kein Migrationsbereich im Verbindungsreiter');
  assert.deepEqual(errors, []);
});
