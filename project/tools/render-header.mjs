#!/usr/bin/env node
// Erzeugt das Kopfbild der Stamm-README (project/assets/knuddels-header.png) aus project/assets/knuddels-header.html.
// Rendert mit dem Playwright-Stand des Bereichs browser-scripts in Microsoft Edge (headless); die Logos stammen aus den
// Bereichen. Aufruf aus dem Repository-Stamm: node project/tools/render-header.mjs
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(ROOT, 'project', 'browser-scripts', 'project', 'package.json'));
const { chromium } = require('playwright');

const source = path.join(ROOT, 'project', 'assets', 'knuddels-header.html');
const target = path.join(ROOT, 'project', 'assets', 'knuddels-header.png');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 360 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(source).href, { waitUntil: 'load' });
  await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
  await page.locator('.header').screenshot({ path: target, type: 'png' });
  console.log(`Kopfbild geschrieben: ${path.relative(ROOT, target)}`);
} finally {
  await browser.close();
}
