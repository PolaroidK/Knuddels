const { spawn, execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium, expect: playwrightExpect } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');
const serial = 'emulator-5582';
const application = 'de.solvex.radiomischwerk';
const remote = '/sdcard/Android/data/' + application + '/files';
const port = 'tcp:18209';
const projectId = 'demo-radio-mischwerk-charts';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], {
  encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000,
}).trim();

exports.check = async ({ db, work }) => {
  const browser = await chromium.launch({ headless: true });
  try {
    const expect = playwrightExpect.configure({ timeout: 15_000 });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE', serviceWorkers: 'block' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' && [18765, 15201, 19209, 18209].includes(Number(url.port))) return route.continue();
      if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/12.19.0/')) return route.continue();
      if (url.pathname.endsWith('/whoIsLive.php')) return route.fulfill({ body: 'autodj' });
      if (url.pathname.endsWith('/history.json')) return route.fulfill({ json: [] });
      return route.abort();
    });
    const page = await context.newPage();
    const url = 'http://127.0.0.1:18765/preview/?firebase=charts-emulator';
    await page.goto(url);
    await expect(page.locator('body')).not.toHaveAttribute('inert', '');
    await page.keyboard.press('Control+Backquote');
    await page.locator('#editor-email').fill('admin@example.invalid');
    await page.locator('#editor-password').fill('Vorschau123!');
    await page.locator('#editor-login-form button[type=submit]').click();
    await expect(page.locator('body')).toHaveAttribute('data-editor-role', 'admin', { timeout: 30_000 });
    await expect(page.locator('#editor-drawer')).toHaveAttribute('aria-hidden', 'true');
    await page.locator('#designs-link').click();
    await expect(page.locator('#seasonal-settings')).toBeVisible();
    const visitor = await context.newPage();
    await visitor.goto(url);
    await expect(visitor.locator('html')).toHaveAttribute('data-appearance', 'standard');
    await checkAndroid({ page, visitor, db, work, expect });
  } finally { await browser.close(); }
};

async function checkAndroid({ page, visitor, db, work, expect }) {
  assert.equal(process.env.GCLOUD_PROJECT, projectId);
  assert.match(adb('emu', 'avd', 'name'), /^Codex_Readme_Screenshots_20261107\b/);
  const rules = fs.readFileSync(path.join(root, 'project/firebase/firestore.rules'), 'utf8');
  const denied = rules.replace(/(match \/appearanceSettings\/current \{\s*allow get: if )true;/, '$1request.auth != null;');
  assert.notEqual(denied, rules);
  async function setRules(content) {
    const response = await fetch('http://127.0.0.1:18209/emulator/v1/projects/' + projectId + ':securityRules', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ignore_errors: false, rules: { files: [{ name: 'firestore.rules', content }] } }),
      signal: AbortSignal.timeout(10_000),
    });
    assert.equal(response.status, 200, await response.text());
  }
  const toggle = page.locator('#seasonal-appearance');
  async function change(christmas, verifyVisitor = true) {
    const expected = christmas ? 'christmas' : 'standard';
    await toggle.setChecked(christmas);
    await expect(page.locator('#seasonal-feedback')).toHaveText('Gestaltung gespeichert.');
    await expect(page.locator('html')).toHaveAttribute('data-appearance', expected);
    if (verifyVisitor) await expect(visitor.locator('html')).toHaveAttribute('data-appearance', expected);
    assert.equal((await db.doc('appearanceSettings/current').get()).data().appearance, expected);
  }

  async function native(phase, steps = []) {
    const run = 'xmas-' + randomUUID();
    const child = spawn('adb', ['-s', serial, 'shell', 'am', 'instrument', '-w', '-e', 'class',
      application + '.FirebaseSeasonalAppearanceTest', '-e', 'seasonalPhase', phase, '-e', 'seasonalRun', run,
      application + '.test/' + application + '.PlaybackTestRunner'], { windowsHide: true });
    let output = '';
    let ended = false;
    child.stdout.on('data', chunk => output += chunk);
    child.stderr.on('data', chunk => output += chunk);
    const finished = new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', () => { ended = true; resolve(); });
    });
    const timer = setTimeout(() => child.kill(), 125_000);
    try {
      for (const [step, action] of steps) {
        const deadline = Date.now() + 35_000;
        let ready = false;
        while (!ended && Date.now() < deadline && !ready) {
          try { ready = adb('shell', 'cat', remote + '/' + run + '-ready-' + step) === step; }
          catch { await wait(200); }
        }
        assert.ok(ready, 'Android-Signal fehlt: ' + step + '\n' + output);
        await action();
        const ack = path.join(work, 'seasonal-ack.txt');
        fs.writeFileSync(ack, step);
        adb('push', ack, remote + '/' + run + '-ack-' + step);
      }
      await finished;
      assert.match(output, /OK \(1 test\)/);
      console.log('Weihnachtsmodus Android ' + phase + ': bestanden.');
    } finally {
      clearTimeout(timer);
      if (!ended) {
        child.kill();
        adb('shell', 'am', 'force-stop', application);
        await finished;
      }
      fs.writeFileSync(path.join(work, 'android-seasonal-' + phase + '.log'), output);
    }
  }

  adb('install', '-r', path.join(root, '../../build/android-radio/android/outputs/apk/debug/android-debug.apk'));
  adb('install', '-r', path.join(root, '../../build/android-radio/android/outputs/apk/androidTest/debug/android-debug-androidTest.apk'));
  adb('shell', 'pm', 'grant', application, 'android.permission.POST_NOTIFICATIONS');
  assert.ok(!adb('reverse', '--list').includes(port), 'Der Prüfport auf dem Emulator muss frei sein.');
  try {
    adb('shell', 'am', 'force-stop', application);
    adb('shell', 'run-as', application, 'rm', '-f',
      'shared_prefs/seasonal_appearance_' + projectId + '_emulator_127.0.0.1_18209.xml');
    await native('empty');
    adb('reverse', port, port);
    await native('live', [
      ['on-1', () => change(true)], ['off-1', () => change(false)],
      ['on-2', () => change(true)], ['off-2', () => change(false)],
      ['playing-offline', () => change(true)], ['playing-online', () => change(false)],
      ['background', () => change(true)],
      ['deny', async () => { await setRules(denied); await change(false, false); }],
      ['restore', async () => {
        // Ein abgelehnter Listener muss ohne Activity-Neustart erneut verbunden werden.
        const log = adb('logcat', '-d', '-t', '1500');
        assert.match(log, /Listen for Query.*appearanceSettings\/current.*PERMISSION_DENIED/);
        await setRules(rules);
        await visitor.reload();
      }],
    ]);
    adb('shell', 'am', 'force-stop', application);
    await change(true);
    await native('reopen');
    adb('shell', 'am', 'force-stop', application);
    adb('reverse', '--remove', port);
    await change(false);
    await native('offline', [['reconnect', () => adb('reverse', port, port)]]);
  } finally {
    await setRules(rules);
    if (adb('reverse', '--list').includes(port)) adb('reverse', '--remove', port);
  }
}
