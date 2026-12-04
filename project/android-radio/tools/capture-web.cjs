const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const work = path.join(root, '../../build/android-radio/web-screenshots');
const target = path.join(root, 'docs/screenshots/web');
const backup = path.join(root, '../../build/android-radio/web-screenshots-previous');
// Nur diese fest begrenzten Aufnahmeordner dürfen ersetzt werden.
const output = path.join(root, '../../build/android-radio');
for (const [base, location] of [[output, work], [root, target], [output, backup]]) {
  const relative = path.relative(base, location);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Ungültiges Aufnahmeziel.');
}
if (fs.existsSync(work)) fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
// Die Browserprüfungen der Abnahme (tests/abnahme/web/) erzeugen mit CAPTURE_WEB_SCREENSHOTS die Aufnahmen;
// sie teilen sich den Vorschauserver auf Port 18765 und laufen deshalb nacheinander.
const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', 'tests/abnahme/web/*.test.cjs'], {
  cwd: __dirname, stdio: 'inherit', env: { ...process.env, CAPTURE_WEB_SCREENSHOTS: 'true' }, timeout: 900_000,
});
if (result.error) console.error(result.error.message);
if (result.status !== 0) process.exit(result.status ?? 1);
for (const name of ['workshop-gold-1920.png', 'desktop.png', 'mobile.png', 'start-desktop-ticker.png', 'start-mobile-ticker.png', 'historie-desktop-expanded.png', 'historie-mobile-expanded.png', 'player-native-1920.png', 'player-native-1280.png', 'player-native-390.png', 'player-native-long.png', 'team-desktop-loading.png', 'sendeplan-desktop-loading.png', ...['desktop','mobile'].flatMap(device=>[`charts-${device}.png`,`charts-${device}-admin.png`,`content-${device}-welcome.png`,...(device==='desktop'?[`content-${device}-editor.png`]:[])]), ...['desktop', 'mobile', 'tablet'].flatMap(device =>
  ['overview', 'profile', ...(device === 'desktop' ? ['editor'] : [])].map(view => `team-${device}-${view}.png`)),
  'charts-desktop-settings.png',...['desktop','mobile'].flatMap(device=>[...[0,3,5,'pending','error'].map(stars=>`charts-${device}-rating-${stars}.png`)]),
  ...['account','page-draft','team','schedule','report'].map(view=>`editor-desktop-${view}.png`),'editor-mobile-report.png','editor-desktop-clean-preview.png',
  ...['desktop', 'mobile'].flatMap(device => ['sendeplan', 'wunschbox', 'historie'].map(page => `${page}-${device}.png`))]) {
  if (!fs.readFileSync(path.join(work, name)).subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    throw new Error('Ungültige PNG-Aufnahme: ' + name);
  }
}
// Nur in der Dokumentation verwendete Vorschaubilder werden versioniert; alle übrigen Aufnahmen bleiben im Build-Ordner.
const docs = path.join(root, 'docs');
const texts = [...fs.readdirSync(docs).filter(name => name.endsWith('.md')).map(name => path.join(docs, name)),
  path.join(root, 'UEBERBLICK.md'), path.join(root, '../../README.md')].map(file => fs.readFileSync(file, 'utf8')).join('\n');
const documented = [...new Set([...texts.matchAll(/screenshots\/web\/([\w.-]+\.png)/g)].map(match => match[1]))];
const selected = path.join(output, 'web-screenshots-documented');
if (fs.existsSync(selected)) fs.rmSync(selected, { recursive: true, force: true });
fs.mkdirSync(selected, { recursive: true });
for (const name of documented) {
  if (!fs.existsSync(path.join(work, name))) throw new Error('Dokumentierte Aufnahme fehlt: ' + name);
  fs.copyFileSync(path.join(work, name), path.join(selected, name));
}
if (fs.existsSync(backup)) fs.rmSync(backup, { recursive: true, force: true });
fs.mkdirSync(path.dirname(target), { recursive: true });
if (fs.existsSync(target)) fs.renameSync(target, backup);
try { fs.renameSync(selected, target); }
catch (error) { if (fs.existsSync(backup)) fs.renameSync(backup, target); throw error; }
if (fs.existsSync(backup)) fs.rmSync(backup, { recursive: true, force: true });
console.log(`${documented.length} dokumentierte Homepage- und Teamaufnahmen erneuert: docs/screenshots/web/`);
