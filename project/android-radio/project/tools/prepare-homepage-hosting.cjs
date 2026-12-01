const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

execFileSync(process.execPath, [path.join(__dirname, 'prepare-homepage-entry.cjs'), '--check'], { stdio: 'inherit' });

// Ausschließlich auf ausdrücklichen Veröffentlichungsauftrag ausführen.
// Normale Vorschauprüfungen kopieren weiterhin nichts in die Hosting-Ausgabe.
const root = path.resolve(__dirname, '../..');
const source = path.join(root, 'project/firebase/hosting/preview');
const target = path.join(root, 'project/firebase/hosting/public');
const work = path.join(root, '../../build/android-radio/homepage-hosting-deployment');
const check = process.argv.includes('--check');
const digest = (file, normalizeLineEndings = false) => {
  const bytes = fs.readFileSync(file);
  const content = normalizeLineEndings ? bytes.toString('utf8').replace(/\r\n/g, '\n') : bytes;
  return crypto.createHash('sha256').update(content).digest('hex');
};

// Neue Modul-URLs umgehen auch noch gültige Browserkopien früherer Hosting-Versionen.
for (const [document, dependency] of [['homepage-entry.js', 'station-context.js'], ['index.html', 'homepage-entry.js']]) {
  const version = digest(path.join(source, dependency), true).slice(0, 12);
  if (!fs.readFileSync(path.join(source, document), 'utf8').includes(`./${dependency}?v=${version}`)) {
    throw new Error(`Die Modul-URL in ${document} muss den aktuellen Inhaltsstand ./${dependency}?v=${version} verwenden.`);
  }
}

// Bild und Positionierung müssen auch bei bereits zwischengespeichertem CSS zusammenpassen.
const layoutVersion = digest(path.join(source, 'viewport-layout.css'), true).slice(0, 12);
if (!fs.readFileSync(path.join(source, 'index.html'), 'utf8')
  .includes(`href="./viewport-layout.css?v=${layoutVersion}"`)) {
  throw new Error(`Die Layout-URL in index.html muss den aktuellen Inhaltsstand ?v=${layoutVersion} verwenden.`);
}

function list(directory, relative = '') {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const name = path.join(relative, entry.name);
    if (entry.name.startsWith('.') || entry.name === 'firebase-local-config.js') return [];
    if (entry.isDirectory()) return entry.name === 'assets' || relative.startsWith('assets')
      ? list(path.join(directory, entry.name), name) : [];
    return relative.startsWith('assets') || /\.(html|css|js|mjs)$/.test(entry.name) ? [name] : [];
  }).sort();
}

// Alle tatsächlich vorhandenen Ausgabedateien, auch versteckte und nicht erzeugte.
function listAll(directory, relative = '') {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const name = path.join(relative, entry.name);
    return entry.isDirectory() ? listAll(path.join(directory, entry.name), name) : [name];
  }).sort();
}

const files = list(source);
if (!files.includes('index.html') || !files.includes('firebase-client.js')) throw new Error('Die Homepage-Quellen sind unvollständig.');
// Einzige dokumentierte zusätzliche Ausgabedatei: die ignorierte Knuddels-Freigabe.
const accessName = 'knuddelsAccess.txt';
const access = path.join(target, accessName);
if (!fs.existsSync(access)) throw new Error('Die vorhandene Knuddels-Freigabedatei fehlt.');
const accessHash = digest(access);
const expected = new Set([...files, accessName]);
const extra = () => listAll(target).filter(name => !expected.has(name));
let runDirectory;
if (!check) {
  // Jeder Lauf sichert den vorherigen Stand getrennt, damit eine Rücknahme nie einen älteren Lauf überschreibt.
  runDirectory = path.join(work, new Date().toISOString().replace(/[:.]/g, '-'));
  if (fs.existsSync(runDirectory)) throw new Error('Die Rücknahmesicherung dieses Laufs existiert bereits.');
  fs.mkdirSync(runDirectory, { recursive: true });
  fs.cpSync(target, path.join(runDirectory, 'public-before'), { recursive: true, errorOnExist: true });
  // Veraltete Ausgabedateien sind in der Sicherung enthalten und werden aus der Hosting-Ausgabe entfernt.
  for (const name of extra()) fs.rmSync(path.join(target, name));
  for (const name of files) {
    const output = path.join(target, name);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.copyFileSync(path.join(source, name), output);
  }
}
for (const name of files) {
  const output = path.join(target, name);
  // Browserquellen vertragen Git-Zeilenenden; Assets und Bereitstellungsbelege bleiben bytegenau.
  const normalizeLineEndings = !name.startsWith(`assets${path.sep}`);
  if (!fs.existsSync(output) || digest(path.join(source, name), normalizeLineEndings) !== digest(output, normalizeLineEndings)) {
    throw new Error(`Hosting-Ausgabe weicht ab: ${name}`);
  }
}
// Private lokale Freigaben und veraltete Dateien dürfen nie mit bereitgestellt werden.
const unexpected = extra();
if (unexpected.length) throw new Error('Nicht erzeugte Dateien in der Hosting-Ausgabe: ' + unexpected.map(name => name.replaceAll(path.sep, '/')).join(', '));
if (digest(access) !== accessHash) throw new Error('Die Knuddels-Freigabedatei wurde verändert.');
if (!check) fs.writeFileSync(path.join(runDirectory, 'prepared.json'), JSON.stringify({
  at: new Date().toISOString(), project: 'radio-mischwerk',
  files: files.map(name => ({ path: name.replaceAll(path.sep, '/'), sha256: digest(path.join(target, name)) })),
}, null, 2) + '\n');
console.log(`${files.length} Homepage-Dateien ${check ? 'mit der Hosting-Ausgabe abgeglichen' : 'für Hosting vorbereitet (Rücknahmesicherung: ' + path.relative(root, runDirectory) + ')'}; Knuddels-Freigabe unverändert.`);
