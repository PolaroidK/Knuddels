'use strict';
// Browserprüfungen der Homepage (Stufe 4) mit node:test und der Playwright-Bibliothek. Jede Testdatei startet
// den isolierten Vorschauserver (serve-web.cjs --test) und einen Chromium; jeder Fall läuft je Profil
// (desktop, mobile) in einem eigenen Browserkontext. test.skip, test.info, test.setTimeout, test.step und
// test.beforeEach verhalten sich wie gewohnt, Erwartungen stammen aus expect der Playwright-Bibliothek.
const fs = require('node:fs');
const path = require('node:path');
const nodeTest = require('node:test');
const { spawn } = require('node:child_process');
const { chromium, expect } = require('@playwright/test');

const TOOLS = path.resolve(__dirname, '../..');
const BASE_URL = 'http://127.0.0.1:18765';
const RESULTS = path.resolve(TOOLS, '../../../build/android-radio/web-tests/results');
const DEFAULT_TIMEOUT = 20_000;
const CONTEXT = { baseURL: BASE_URL, locale: 'de-DE', timezoneId: 'Europe/Berlin', reducedMotion: 'reduce', serviceWorkers: 'block' };
const PROJECTS = [
  { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
];

class Skip extends Error {}
const hooks = [];
let current = null, browser = null, server = null, prepared = false;

// Der Vorschauserver hat einen festen Port; parallel laufende Testdateien warten über eine Sperrdatei aufeinander.
const LOCK = path.join(RESULTS, '..', 'server.lock');
function holderAlive(file) {
  try { process.kill(Number(fs.readFileSync(file, 'utf8')), 0); return true; } catch { return false; }
}
async function acquireLock() {
  fs.mkdirSync(path.dirname(LOCK), { recursive: true });
  for (const end = Date.now() + 30 * 60_000; Date.now() < end;) {
    try { fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' }); return; } catch {}
    if (!holderAlive(LOCK)) { try { fs.rmSync(LOCK, { force: true }); } catch {} continue; }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('Der Vorschauserver bleibt von einem anderen Lauf belegt.');
}
function releaseLock() {
  try { if (fs.readFileSync(LOCK, 'utf8') === String(process.pid)) fs.rmSync(LOCK, { force: true }); } catch {}
}

async function startServer() {
  await acquireLock();
  const child = spawn(process.execPath, [path.join(TOOLS, 'serve-web.cjs'), '--test'], { cwd: TOOLS, stdio: 'ignore', windowsHide: true });
  let exited = false;
  child.on('exit', () => { exited = true; });
  for (let attempt = 0; attempt < 150; attempt++) {
    if (exited) { releaseLock(); throw new Error('Der Vorschauserver auf Port 18765 ließ sich nicht starten (Port belegt?).'); }
    try { if ((await fetch(`${BASE_URL}/public/`, { signal: AbortSignal.timeout(1000) })).ok) return child; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  child.kill();
  releaseLock();
  throw new Error('Der Vorschauserver auf Port 18765 antwortet nicht.');
}

function prepare() {
  if (prepared) return;
  prepared = true;
  nodeTest.before(async () => { server = await startServer(); browser = await chromium.launch(); });
  nodeTest.after(async () => {
    await browser?.close();
    if (server && server.exitCode === null) await new Promise(resolve => { server.once('exit', resolve); server.kill(); });
    releaseLock();
  });
}

// Bricht einen Fall ab, sobald seine (mit test.setTimeout änderbare) Zeitgrenze überschritten ist.
async function withinTimeout(promise, info) {
  const start = Date.now();
  let timer;
  const guard = new Promise((_, reject) => {
    const check = () => Date.now() - start > info.timeout
      ? reject(new Error(`Zeitgrenze von ${info.timeout} ms überschritten.`)) : (timer = setTimeout(check, 250));
    timer = setTimeout(check, 250);
  });
  try { return await Promise.race([promise, guard]); } finally { clearTimeout(timer); }
}

function test(title, body) {
  prepare();
  for (const project of PROJECTS) {
    nodeTest.test(`${title} [${project.name}]`, { timeout: 600_000 }, async t => {
      const folder = path.join(RESULTS, `${title}-${project.name}`.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 120));
      const info = {
        title, project: { name: project.name }, timeout: DEFAULT_TIMEOUT,
        outputPath: name => { fs.mkdirSync(folder, { recursive: true }); return path.join(folder, name); },
      };
      current = info;
      const context = await browser.newContext({ ...CONTEXT, ...project.use });
      try {
        const page = await context.newPage();
        await withinTimeout((async () => {
          for (const hook of hooks) await hook({ page, context, browser }, info);
          await body({ page, context, browser }, info);
        })(), info);
      } catch (error) {
        if (error instanceof Skip) { t.skip(error.message); return; }
        throw error;
      } finally {
        current = null;
        await context.close();
      }
    });
  }
}

test.skip = (condition = true, reason = '') => { if (condition) throw new Skip(reason); };
test.info = () => current;
test.setTimeout = milliseconds => { current.timeout = milliseconds; };
test.step = async (name, body) => body();
test.beforeEach = hook => { hooks.push(hook); };

module.exports = { test, expect };
