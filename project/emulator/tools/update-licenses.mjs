import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Führt die Lizenztexte der ausgelieferten fremden Bestandteile unter licenses/ und die Tabelle in
// THIRD_PARTY_NOTICES.md. Quellen sind ausschließlich die installierten Pakete nach `npm ci` im Ordner
// Emulator/ und `node node_modules/electron/install.js` (Electron-Binary samt Lizenzdateien).
// Aufruf: node project/emulator/tools/update-licenses.mjs        (schreibt licenses/ und die Tabelle neu)
//         Der Test Emulator/test/third-party-licenses.test.js prüft denselben Stand ohne zu schreiben.

const areaRoot = fileURLToPath(new URL('../', import.meta.url));
const TABLE_START = '<!-- Lizenztabelle: von tools/update-licenses.mjs erzeugt -->';
const TABLE_END = '<!-- Ende der Lizenztabelle -->';
const LICENSE_FILE = /^(?:licen[cs]e|copying)(?:[.-].*)?$/i;

function packageLicense(manifest) {
  const value = manifest.license ?? manifest.licenses;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(entry => entry.type ?? entry).join(' oder ');
  if (value && typeof value === 'object') return value.type;
  return 'ohne Angabe';
}

// Electron-Laufzeit und alle produktiven npm-Pakete laut package-lock.json, je Name und Version einmal.
export function collectComponents(root = areaRoot) {
  const emulatorDir = join(root, 'Emulator');
  const lock = JSON.parse(readFileSync(join(emulatorDir, 'package-lock.json'), 'utf8'));
  const electronDir = join(emulatorDir, 'node_modules', 'electron');
  const electronVersion = JSON.parse(readFileSync(join(electronDir, 'package.json'), 'utf8')).version;
  if (electronVersion !== lock.packages['node_modules/electron']?.version) {
    throw new Error('Installiertes Electron entspricht nicht package-lock.json; zuerst npm ci ausführen.');
  }
  const components = [{
    name: 'Electron (mit Chromium und Node.js)', version: electronVersion, license: 'MIT; Chromium und enthaltene Bestandteile mit eigenen Lizenzen',
    texts: [
      { source: join(electronDir, 'dist', 'LICENSE'), target: 'electron-LICENSE.txt', packaged: 'LICENSE.electron.txt' },
      { source: join(electronDir, 'dist', 'LICENSES.chromium.html'), target: 'electron-LICENSES.chromium.html', packaged: 'LICENSES.chromium.html' },
    ],
  }];
  const seen = new Set();
  for (const [location, entry] of Object.entries(lock.packages)) {
    if (!location || entry.dev || entry.devOptional) continue;
    const name = location.slice(location.lastIndexOf('node_modules/') + 'node_modules/'.length);
    const packageDir = join(emulatorDir, location);
    const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
    if (manifest.version !== entry.version) throw new Error(`${location}: installiert ${manifest.version}, gesperrt ${entry.version}; zuerst npm ci ausführen.`);
    const key = `${name}@${entry.version}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const prefix = `${name.replace('/', '__')}-${entry.version}`;
    let files = readdirSync(packageDir).filter(file => LICENSE_FILE.test(file)).sort();
    let note = '';
    if (!files.length) {
      // Ohne eigene Lizenzdatei steht der Lizenztext im Readme des Pakets; es wird unverändert übernommen.
      files = readdirSync(packageDir).filter(file => /^readme(?:\.md)?$/i.test(file));
      note = ' (Lizenztext im Readme des Pakets)';
      if (!files.length) throw new Error(`${key}: weder Lizenzdatei noch Readme mit Lizenztext gefunden.`);
    }
    components.push({
      name, version: entry.version, license: packageLicense(manifest) + note,
      texts: files.map(file => ({ source: join(packageDir, file), target: files.length === 1 && !note ? `${prefix}-LICENSE.txt` : `${prefix}-${file}.txt` })),
    });
  }
  const [electron, ...packages] = components;
  packages.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en', { numeric: true }));
  return [electron, ...packages];
}

export function normalize(text) { return text.replace(/\r\n/g, '\n'); }

export function noticeTable(components) {
  const rows = components.map(component => `| ${component.name} | ${component.version} | ${component.license} | ${component.texts.map(text => '`licenses/' + text.target + '`').join(', ')} |`);
  return [TABLE_START, '| Bestandteil | Version | Lizenz | Lizenztext |', '| --- | --- | --- | --- |', ...rows, TABLE_END].join('\n');
}

export function replaceTable(notices, table) {
  const start = notices.indexOf(TABLE_START), end = notices.indexOf(TABLE_END);
  if (start < 0 || end < start) throw new Error('THIRD_PARTY_NOTICES.md enthält die Markierungen der Lizenztabelle nicht.');
  return notices.slice(0, start) + table + notices.slice(end + TABLE_END.length);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const components = collectComponents();
  const licensesDir = join(areaRoot, 'licenses');
  rmSync(licensesDir, { recursive: true, force: true });
  mkdirSync(licensesDir);
  for (const text of components.flatMap(component => component.texts)) copyFileSync(text.source, join(licensesDir, text.target));
  const noticesPath = join(areaRoot, 'THIRD_PARTY_NOTICES.md');
  writeFileSync(noticesPath, replaceTable(readFileSync(noticesPath, 'utf8'), noticeTable(components)));
  console.log(`${components.length} Bestandteile, ${readdirSync(licensesDir).length} Lizenzdateien unter licenses/.`);
  if (!existsSync(join(licensesDir, 'electron-LICENSES.chromium.html'))) process.exitCode = 1;
}
