#!/usr/bin/env node
// Erzeugt die gleich großen Vorschaukacheln der Stamm-README (project/assets/previews/<bereich>.jpg) aus den echten,
// in den Bereichen gepflegten Aufnahmen mit synthetischen Daten. Bei geänderten Aufnahmen neu erzeugen.
// Rendert mit dem Playwright-Stand des Bereichs browser-scripts in Microsoft Edge (headless).
// Aufruf aus dem Repository-Stamm: node project/tools/render-previews.mjs [bereich …]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(ROOT, 'project', 'browser-scripts', 'project', 'package.json'));
const { chromium } = require('playwright');

// Anordnung: row nebeneinander, column untereinander. fit "top" zeigt bei hohen Aufnahmen den oberen Teil.
const PREVIEWS = {
  'hall-of-games': { images: ['project/docs/screenshots/hall-of-games-emulator.jpg'] },
  'michasecke': { images: ['project/docs/screenshots/wohnzimmer-vorschau.png'] },
  'only-men': { images: ['project/docs/screenshots/onlymen-entdecken-beispieldaten.png'], fit: 'top' },
  'mischwerk': { images: ['project/assets/mischwerk-header.png', 'project/docs/screenshots/radio-harmonie-breit.png'], layout: 'column' },
  'android-radio': {
    images: ['project/android/screenshots/01_start.webp', 'project/android/screenshots/03_wunschbox.webp', 'project/android/screenshots/04_sendeplan.webp'],
    layout: 'row',
  },
  'live-studio': { images: ['project/docs/screenshots/live-studio-beispielbibliothek.png'] },
  'musikredaktion': { images: ['project/docs/screenshots/musikredaktion-beispieltitel.png'] },
  'verwaltung': { images: ['project/docs/screenshots/verwaltung-berechtigungen.png'] },
  'emulator': { images: ['project/docs/screenshots/k-userapp-emulator-beispielchannel.png'] },
  'mychannel-deploy': { images: ['project/docs/screenshots/dashboard-beispiel.png'] },
  'kcode-studio': { images: ['project/docs/screenshots/kcode-studio-vorschau.png'] },
  'quickkeys': { images: ['project/docs/screenshots/quickkeys-1.0.png'] },
  'browser-scripts': { images: ['project/docs/screenshots/admincall-verwarnung.png'], fit: 'top' },
  'anti-extremismus-tool': { images: ['project/docs/screenshots/kontextpruefung-beispiel.png'] },
};

const requested = process.argv.slice(2);
const unknown = requested.filter(area => !PREVIEWS[area]);
if (unknown.length) throw new Error(`Unbekannter Bereich: ${unknown.join(', ')}`);
const STYLE = `
  html, body { margin: 0; }
  .tile { width: 760px; height: 428px; box-sizing: border-box; padding: 24px; display: flex; gap: 18px; align-items: center;
    justify-content: center; overflow: hidden; background: linear-gradient(120deg, #0b1626 0%, #13284a 55%, #0f3d63 100%); }
  .column { flex-direction: column; }
  .tile img { display: block; min-width: 0; min-height: 0; max-width: 100%; max-height: 100%; border-radius: 8px;
    box-shadow: 0 8px 26px rgba(0, 0, 0, 0.45); }
  .row img { flex: 0 1 auto; width: auto; }
  .column img { width: 100%; max-height: none; }
  .top { align-items: flex-start; padding: 24px 24px 0; }
  .top img { max-height: none; width: 620px; }
`;

const target = path.join(ROOT, 'project', 'assets', 'previews');
fs.mkdirSync(target, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 760, height: 428 }, deviceScaleFactor: 1 });
// Eine Datei im selben Ursprung wie die Bilder, damit Edge die lokalen Aufnahmen laden darf.
const work = path.join(ROOT, 'build', 'repository');
fs.mkdirSync(work, { recursive: true });
const source = path.join(work, 'preview.html');
try {
  for (const [area, { images, layout = 'row', fit = 'contain' }] of Object.entries(PREVIEWS)) {
    if (requested.length && !requested.includes(area)) continue;
    const tags = images.map(image => `<img src="${pathToFileURL(path.join(ROOT, 'project', area, image)).href}" alt="">`).join('');
    fs.writeFileSync(source, `<!doctype html><meta charset="utf-8"><style>${STYLE}</style><div class="tile ${layout} ${fit}">${tags}</div>`);
    await page.goto(pathToFileURL(source).href, { waitUntil: 'load' });
    await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
    await page.locator('.tile').screenshot({ path: path.join(target, `${area}.jpg`), type: 'jpeg', quality: 86 });
    console.log(`Vorschau geschrieben: project/assets/previews/${area}.jpg`);
  }
} finally {
  await browser.close();
}
