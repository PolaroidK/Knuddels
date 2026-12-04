import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, renameSync, existsSync, lstatSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
// Direktes Löschen eigener Ausgaben unter build/browser-scripts/ über den gemeinsamen Pfadhelfer (Baustein npm-tests).
import { removeBuildPath } from '../../tools/testing/paths.cjs';
import { bundleModules } from './bundle-modules.mjs';
import { validateWarningCollection } from '../src/warning-format.mjs';

// Bereichswurzel project/browser-scripts/ im Repository-Stamm.
export const root = fileURLToPath(new URL('../', import.meta.url));
// Temporäre Ausgaben liegen im Repository-Stamm unter build/browser-scripts/; der Pfad wird
// relativ zur Bereichswurzel gebildet, nie relativ zum Aufrufverzeichnis.
export const buildDirectory = (directory = root) => resolve(directory, '../../build/browser-scripts');
export const buildRoot = buildDirectory(root);
// Die Paketmetadaten sind die gemeinsame Scriptliste für Build und Prüfungen: version ist die einzige
// maßgebliche Produktversion aller Scripts, userscriptCategories ordnet jede Scriptquelle ihrer Kategorie zu.
export function readDistributionEntries(directory = root) {
  const config = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  const { version, userscriptCategories: categoriesByName } = config;
  if (typeof version !== 'string' || !/^\d+\.\d+$/.test(version)) throw new Error('Die Produktversion version in package.json muss X.Y lauten.');
  if (!categoriesByName || typeof categoriesByName !== 'object' || Array.isArray(categoriesByName)) {
    throw new Error('Die Scriptliste userscriptCategories fehlt oder ist ungültig.');
  }
  const files = Object.keys(categoriesByName);
  const reserved = name => /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)/i.test(name);
  if (!files.length || files.some(name => !/^[A-Za-z0-9][A-Za-z0-9_.-]*\.js$/.test(name) || reserved(name) ||
      typeof categoriesByName[name] !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(categoriesByName[name]) || reserved(categoriesByName[name]))) {
    throw new Error('Ungültiger Scriptdateiname oder ungültige Kategorie in userscriptCategories.');
  }
  if (new Set(files.map(name => name.toLowerCase())).size !== files.length) {
    throw new Error('Die Scriptliste enthält unter Windows kollidierende Dateinamen.');
  }
  if (!files.includes('extended_admincall.js')) throw new Error('Admincall fehlt in der Scriptliste.');
  const categories = [...new Set(files.map(name => categoriesByName[name]))];
  if (new Set(categories.map(name => name.toLowerCase())).size !== categories.length) throw new Error('Unter Windows kollidierende Kategorien.');
  return files.map(name => ({ name, version, category: categoriesByName[name], path: categoriesByName[name] + '/' + name }));
}

export const readDistributionFiles = (directory = root) => readDistributionEntries(directory).map(entry => entry.name);
export const distributionEntries = readDistributionEntries();
export const distributionFiles = distributionEntries.map(entry => entry.name);
export function distributionPath(name) {
  const entry = distributionEntries.find(entry => entry.name === name);
  if (!entry) throw new Error('Nicht registriertes Script: ' + name);
  return join(root, 'dist', entry.path);
}

// Keine Verknüpfungen verfolgen; auch unbekannte und leere Ordner sind Bestand.
export function distributionTree(directory) {
  const files = [], directories = [];
  function visit(path, prefix = '') {
    if (lstatSync(path).isSymbolicLink()) throw new Error('Verknüpfung in dist/ ist nicht zulässig.');
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      if (entry.isSymbolicLink()) throw new Error('Verknüpfung in dist/: ' + relative);
      if (entry.isDirectory()) { directories.push(relative); visit(join(path, entry.name), relative + '/'); }
      else if (entry.isFile()) files.push(relative);
      else throw new Error('Ungeeigneter Eintrag in dist/: ' + relative);
    }
  }
  if (existsSync(directory)) visit(directory);
  return { files: files.sort(), directories: directories.sort() };
}

// Windows kann gerade geschriebene Ordner kurzzeitig sperren. Dauerhafte
// Fehler bleiben Fehler; ein zwischenzeitlich belegtes Ziel wird nicht ersetzt.
function renameBuildDirectory(source, destination) {
  for (let attempt = 0; ; attempt++) {
    try { renameSync(source, destination); return; }
    catch (error) {
      if (process.platform !== 'win32' || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)
          || attempt >= 4 || existsSync(destination)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50 * 2 ** attempt);
      if (existsSync(destination)) throw error;
    }
  }
}

const moduleMarker = '/*__BROWSER_SCRIPTS_MODULES__*/';
// Scripts mit fachlichen Modulen und ihr Quellordner unter src/.
const moduleDirectories = { 'extended_admincall.js': 'admincall', 'Extended_EMS.js': 'ems', 'Extended_Photo_Administration.js': 'photo', 'Extended_Forum.js': 'forum' };

// Statische Stylesheets: keine Nachladewege oder ausführbaren CSS-Inhalte.
function checkedStyle(name, css) {
  let depth = 0;
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '');
  for (const char of body) {
    if (char === '{') depth++;
    if (char === '}' && --depth < 0) throw new Error('Ungültiges CSS: ' + name);
  }
  if (depth !== 0 || /@import\b|expression\s*\(|javascript:|<\/style|^\s*\/\//im.test(body)
      || (name === 'forum.css' && /url\s*\(/i.test(body))) throw new Error('Ungültiges CSS: ' + name);
  return css;
}

// Forum-Farben stammen aus den führenden Admincall-Stylesheets.
function forumPalette(styles) {
  const light = styles['ac_light.css'], dark = styles['ac_dark.css'];
  const cssVariable = (css, name) => {
    const value = css.match(new RegExp('--ac-' + name + ':\\s*([^;{}]+);'))?.[1].trim();
    if (!value || !/^(?:#[a-f0-9]{3,8}|white|black|rgba?\([\d.,\s]+\))$/i.test(value)) throw new Error('Ungültige gemeinsame Forum-Farbe: ' + name);
    return value;
  };
  const brand = styles['ac_base.css'].match(/#main h2\s*\{\s*color:\s*(#[a-f\d]{3,8}|rgb\([\d,\s]+\))/i)?.[1];
  if (!brand) throw new Error('Die gemeinsame violette Forum-Farbe fehlt.');
  const palette = (css, mode) => {
    const values = { page: cssVariable(css, mode === 'light' ? 'calendar-day' : 'page'), surface: cssVariable(css, 'calendar-page'),
      text: cssVariable(css, 'text'), soft: cssVariable(css, 'calendar-day'), line: cssVariable(css, 'calendar-border'),
      'source-muted': cssVariable(css, 'calendar-muted'), accent: cssVariable(css, 'calendar-accent'), brand,
      button: cssVariable(light, 'calendar-accent'), 'on-button': cssVariable(light, 'calendar-page') };
    return 'html[data-polaroid-forum="' + mode + '"] { color-scheme: ' + mode + '; '
      + Object.entries(values).map(([key, value]) => '--pf-' + key + ': ' + value + ';').join(' ')
      + ' --pf-muted: color-mix(in srgb, var(--pf-source-muted) 78%, var(--pf-text)); }\n';
  };
  return palette(light, 'light') + palette(dark, 'dark');
}

function readForumIcon(directory) {
  const icon = readFileSync(join(directory, 'assets/forum-icon.png'));
  if (icon.length < 33 || icon.length > 65536 || !icon.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      || icon.toString('ascii', 12, 16) !== 'IHDR' || icon.readUInt32BE(16) !== 128 || icon.readUInt32BE(20) !== 128
      || icon[24] !== 8 || icon[25] !== 6) throw new Error('Ungültiges Forum-PNG: 128 × 128 Pixel mit echtem Alphakanal, höchstens 64 KiB erforderlich.');
  return icon;
}

export function build({ check = false, directory = root } = {}) {
  const sourceDirectory = join(directory, 'src');
  const distributionDirectory = join(directory, 'dist');
  const entries = readDistributionEntries(directory);
  const files = entries.map(entry => entry.name);
  const unlistedScripts = readdirSync(sourceDirectory).filter(name => /\.js$/i.test(name) && !files.includes(name));
  if (unlistedScripts.length) throw new Error('Nicht registrierte Scriptquellen: ' + unlistedScripts.join(', '));
  const text = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n?/g, '\n');
  const sources = entries.map(entry => ({
    ...entry,
    content: Buffer.from(text(readFileSync(join(sourceDirectory, entry.name))), 'utf8'),
  }));
  const standard = JSON.parse(text(readFileSync(join(sourceDirectory, 'Warntexts_default.json'))));
  validateWarningCollection(standard, { schemaVersion: 2, standardRevision: '2026-11-17',
    ...Object.fromEntries(['commonWarns', 'aetWarns', 'profileContentWarns', 'profilePictureWarns', 'verifyWarns'].map(key => [key, []])) });
  const css = name => checkedStyle(name, text(readFileSync(join(sourceDirectory, name))));
  const styles = Object.fromEntries(['ac_base.css', 'ac_light.css', 'ac_dark.css', 'ems.css', 'photo.css', 'forum.css'].map(name => [name, css(name)]));
  const resources = {
    extended_admincall: {
      '/*__BROWSER_SCRIPTS_WARNING_STANDARD__*/ {}': standard,
      '/*__BROWSER_SCRIPTS_AC_BASE_CSS__*/ ""': styles['ac_base.css'],
      '/*__BROWSER_SCRIPTS_AC_LIGHT_CSS__*/ ""': styles['ac_light.css'],
      '/*__BROWSER_SCRIPTS_AC_DARK_CSS__*/ ""': styles['ac_dark.css'],
    },
    Extended_EMS: { '/*__BROWSER_SCRIPTS_EMS_CSS__*/ ""': styles['ems.css'] },
    Extended_Photo_Administration: { '/*__BROWSER_SCRIPTS_PHOTO_CSS__*/ ""': styles['photo.css'] },
    Extended_Forum: {
      '/*__BROWSER_SCRIPTS_FORUM_CSS__*/ ""': forumPalette(styles) + styles['forum.css'],
      '/*__BROWSER_SCRIPTS_FORUM_ICON__*/ ""': 'data:image/png;base64,' + readForumIcon(directory).toString('base64'),
    },
  };
  for (const file of sources) {
    const moduleDirectory = moduleDirectories[file.name];
    if (!moduleDirectory) continue;
    // Die fachlichen Module werden zu einem installierbaren Script zusammengesetzt.
    let content = file.content.toString('utf8');
    if (content.split(moduleMarker).length !== 2) throw new Error('Modul-Buildmarkierung fehlt oder ist mehrfach vorhanden: ' + file.name);
    content = content.replace(moduleMarker, () => bundleModules(join(sourceDirectory, moduleDirectory, 'main.mjs')).trimEnd());
    for (const [token, value] of Object.entries(resources[file.name.replace(/\.js$/, '')])) {
      if (content.split(token).length !== 2) throw new Error('Ressourcen-Buildmarkierung fehlt oder ist mehrfach vorhanden: ' + token);
      content = content.replace(token, () => JSON.stringify(value));
    }
    file.content = Buffer.from(content, 'utf8');
  }
  for (const { name, content } of sources) {
    const result = spawnSync(process.execPath, ['--check'], { input: content, encoding: 'utf8' });
    if (result.status !== 0) throw new Error('Ungültige Userscript-Syntax: ' + name);
  }
  // Jede Scriptquelle trägt genau eine @version-Angabe, und sie gleicht der Produktversion aus package.json.
  for (const { name, version, content } of sources) {
    const declared = [...content.toString('utf8').matchAll(/^\/\/ @version[ \t]+(\S+)[ \t]*$/gm)].map(match => match[1]);
    if (declared.length !== 1 || declared[0] !== version) throw new Error(`@version in src/${name} muss genau einmal der Produktversion ${version} aus package.json entsprechen.`);
  }
  const existing = distributionTree(distributionDirectory);
  const paths = entries.map(entry => entry.path).sort();
  const categories = [...new Set(entries.map(entry => entry.category))].sort();
  // Die bisherigen flachen eigenen Ausgaben dürfen ausschließlich beim Build umziehen.
  const unexpected = [...existing.files.filter(path => !paths.includes(path) && !files.includes(path)),
    ...existing.directories.filter(path => !categories.includes(path))];
  if (unexpected.length) throw new Error('Unerwartete Dateien oder Ordner in dist/: ' + unexpected.join(', '));

  if (check) {
    if (JSON.stringify(existing.files) !== JSON.stringify(paths) || JSON.stringify(existing.directories) !== JSON.stringify(categories))
      throw new Error('dist/ hat eine veraltete oder unvollständige Ausgabeordnung. Bitte npm run build --prefix project/browser-scripts ausführen.');
    for (const { path, content } of sources) {
      if (!content.equals(readFileSync(join(distributionDirectory, path)))) {
        throw new Error(`dist/${path} fehlt oder ist veraltet. Bitte npm run build --prefix project/browser-scripts ausführen.`);
      }
    }
    console.log(`Auslieferung OK: ${sources.length} Dateien stimmen mit den festgelegten Quellen überein.`);
    return;
  }

  // Alle Eingaben sind geprüft, bevor der letzte gültige Stand berührt wird.
  const buildRoot = buildDirectory(directory);
  mkdirSync(buildRoot, { recursive: true });
  const work = mkdtempSync(join(buildRoot, 'browser-dist-'));
  const next = join(work, 'next'), previous = join(work, 'previous');
  let movedPrevious = false;
  let recoveryRequired = false;
  try {
    for (const { path, content } of sources) {
      const destination = join(next, path);
      mkdirSync(dirname(destination), { recursive: true }); writeFileSync(destination, content);
    }
    if (existsSync(distributionDirectory)) { renameBuildDirectory(distributionDirectory, previous); movedPrevious = true; }
    renameBuildDirectory(next, distributionDirectory);
  } catch (error) {
    try {
      if (movedPrevious) renameBuildDirectory(previous, distributionDirectory);
    } catch (rollbackError) {
      recoveryRequired = true;
      throw new Error('Rücksicherung fehlgeschlagen; Sicherungen unter ' + work, { cause: rollbackError });
    }
    throw error;
  } finally {
    if (!recoveryRequired) removeBuildPath('browser-scripts', work, { root: resolve(directory, '../..') });
  }
  console.log(`Auslieferung erstellt: ${sources.length} Dateien nach Kategorie unter dist/.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some(argument => !['--check', '--list'].includes(argument))) {
    throw new Error('Aufruf: node project/browser-scripts/tools/build.mjs [--check | --list]');
  }
  if (args.includes('--list')) console.log(distributionEntries.map(entry => 'dist/' + entry.path).join('\n'));
  else build({ check: args.includes('--check') });
}
