"use strict";
// Isolierte Funktionsvorschau des Studios mit synthetischen Daten und simuliertem Audio.
// Ohne Argument: sichtbares, bedienbares Fenster (npm run preview); nur das Liveinfo-Fenster
// ruft dann öffentliche DWD-/RSS-Quellen ab.
// --screenshots: verborgene Offscreen-Aufnahme der README-Vorschau nach
// build/live-studio/test-work/readme-candidate.png; öffnet weder Geräte noch Netzverbindungen.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const session = require("./studio-preview-session.cjs");
const screenshots = process.argv.includes("--screenshots");
session.ensureElectron(__filename, { visible: !screenshots });

const app = session.prepareIsolatedApp();
let win;
const watchdog = screenshots ? setTimeout(() => {
  console.error('Die README-Aufnahme hat ihre Laufzeitgrenze von zwei Minuten überschritten.');
  win?.destroy(); app.exit(1);
}, 120000) : null;

async function showInteractivePreview(ctx) {
  await ctx.evaluate('qa.seedReadmePreview()');
  win.setTitle('MischWerk Live Studio – isolierte Funktionsvorschau');
  const closed = new Promise(resolve => win.once('closed', resolve));
  win.show();
  console.log('Sichtbare Funktionsvorschau mit synthetischen Studiodaten und simuliertem Audio. Nur das Liveinfo-Fenster ruft öffentliche DWD-/RSS-Quellen ab.');
  await closed;
}

async function captureReadmePreview(ctx) {
  const { evaluate, snapshot, delay, work, captureStudioPage } = ctx;
  // Derselbe Renderer mit isoliertem Profil und ausschließlich synthetischer IPC.
  await require("../tests/hilfen/studio/studio-contrast.cjs").checkActiveContrasts(ctx);
  await evaluate("qa.seedReadmePreview()");
  assert.equal(win.isVisible(), false, "die Aufnahme übernimmt den Desktop nicht");
  assert.deepEqual((await snapshot()).errors, [], "keine Fehler in der Vorschau");
  assert.equal((await snapshot()).queue.length, 4);
  await evaluate("document.fonts.ready");
  await delay(200);
  const png = (await captureStudioPage()).toPNG();
  assert.ok(png.length > 10000, "die Aufnahme enthält eine gerenderte Oberfläche");
  const target = path.join(work, "readme-candidate.png");
  await fs.writeFile(target, png);
  console.log(`Isolierte README-Vorschau erzeugt: ${target}. Vor Übernahme visuell prüfen.`);
}

async function main() {
  // Die Vorschau startet ohne die künstliche Startsperre der Prüfsuite.
  const ctx = await session.openStudio({ interactive: !screenshots, holdStartup: false });
  win = ctx.win;
  await ctx.waitUntilReady();
  if (screenshots) await captureReadmePreview(ctx);
  else await showInteractivePreview(ctx);
}

main().then(() => { clearTimeout(watchdog); if (win && !win.isDestroyed()) win.destroy(); app.exit(0); }).catch(error => {
  clearTimeout(watchdog); console.error(error.stack); if (win && !win.isDestroyed()) win.destroy(); app.exit(1);
});
