// Baut den FTP-Stand: project/src -> dist/ (Backend und WebApp).
// Der Build entsteht zuerst in einem Temp-Ordner; dist/ wird nur bei Erfolg ersetzt.
// Aufruf (Repository-Stamm): node project/hall-of-games/project/tools/buildDist.js [--check]   (--check vergleicht nur)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const childProcess = require('child_process');
const GAME_PACKAGES = require('../config/game-packages');
const { cacheRevisions } = require('./cacheRevisions');
const { loadBugReceiver } = require('./bugReceiverConfig');
const { inspectDist } = require('./distInspection');
const { preparePlayerNews } = require('./buildPlayerNews');
const { releaseIdentity, writeReleaseMetadata } = require('./buildReleaseMetadata');
const { recycleBuild } = require('./recycleBuild');
const { AREA_ROOT, BUILD_ROOT } = require('./areaPaths');
let preparedSources = new Map();

const ROOT = AREA_ROOT;
const BACKEND = path.join(ROOT, 'project', 'src', 'backend');
const CLIENT = path.join(ROOT, 'project', 'src', 'client');
const DIST = path.join(BUILD_ROOT, 'dist');
// Temporäre Kandidaten, Rollbackkopien und das interne Manifest liegen unter build/hall-of-games/.
const BUILD = BUILD_ROOT;
const MAX_CHARS = 9500;
const APPROVED_3D_VENDOR_BUNDLES = new Set(['games/schach/app/vendor/hog-chess-three.js', 'games/knuddelturm/app/vendor/hog-knuddelturm-three.js']);
const MODULE_DIRS = ['core', 'domain', 'ui', 'shared', 'games'];
const CACHEABLE_ASSET = /\.(?:css|gif|jpe?g|js|json|png|svg|webp|glb)(?:[?#].*)?$/i;

function sourceFiles(root, label) {
  return listFiles(root, root).map((file) => ({ file: path.join(root, file), key: label + '/' + file }));
}

function sourceContent(file) {
  const value = preparedSources.get(file) || fs.readFileSync(file);
  // Cache-Kennungen und FTP-Texte dürfen nicht vom Checkout-Zeilenende abhängen.
  return /\.(?:js|html|css|config|json|svg|txt)$/i.test(file) ? Buffer.from(value.toString('utf8').replace(/\r\n/g, '\n')) : value;
}

function clientRuntimeModules() {
  const modules = new Map();
  Object.keys(GAME_PACKAGES).forEach((id) => {
    (GAME_PACKAGES[id].clientRuntimeModules || []).forEach((module) => {
      if (!module || typeof module.source !== 'string' || typeof module.target !== 'string') {
        throw new Error('Ungültiges Client-Laufzeitmodul im Paketmanifest: ' + id);
      }
      if (modules.has(module.target) && modules.get(module.target) !== module.source) {
        throw new Error('Mehrdeutiges Client-Laufzeitmodul: ' + module.target);
      }
      modules.set(module.target, module.source);
    });
  });
  return Array.from(modules, ([target, source]) => ({ source: source, target: target }));
}

function releaseRevision() {
  return cacheRevisions(sourceFiles(CLIENT, 'client'), sourceFiles(BACKEND, 'backend'), GAME_PACKAGES, sourceContent);
}

function revisionForFile(file, revisions) {
  const match = String(file).match(/^games\/([^/]+)\//);
  return match && revisions.games[match[1]] ? revisions.games[match[1]] : revisions.default;
}

function cacheUrl(url, revision) {
  if (!CACHEABLE_ASSET.test(url) || /^(?:[a-z]+:|\/\/|#)/i.test(url)) { return url; }
  return url + (url.indexOf('?') === -1 ? '?' : '&') + 'v=' + revision;
}

function rewriteClientAssets(text, extension, revision) {
  if (extension === '.html') {
    return text.replace(/\b(?:href|src)=(['"])([^'"]+)\1/g, (match, quote, url) => match.replace(url, cacheUrl(url, revision)));
  }
  if (extension === '.css') {
    return text.replace(/url\((['"]?)([^'")]+)\1\)/g, (match, quote, url) => 'url(' + quote + cacheUrl(url, revision) + quote + ')');
  }
  if (extension === '.js') {
    return text.replace(/(\bfrom\s+['"])([^'"]+)(['"])/g, (match, start, url, end) => start + cacheUrl(url, revision) + end).replace(/(\bimport\(\s*['"])([^'"]+)(['"]\s*\))/g, (match, start, url, end) => start + cacheUrl(url, revision) + end);
  }
  return text;
}

function releasedHtmlPath(file, revision) { return file.replace(/\.html$/, '.' + revision + '.html'); }

function isApproved3dVendorBundle(file) {
  return APPROVED_3D_VENDOR_BUNDLES.has(path.relative(CLIENT, file).split(path.sep).join('/'));
}

function isReleasedClientFile(file) {
  return true;
}

function copyChecked(from, to, revision) {
  const extension = path.extname(from).toLowerCase();
  if (['.js', '.html', '.css', '.config', '.txt'].includes(extension)) {
    let text = sourceContent(from).toString('utf8');
    if (revision) { text = rewriteClientAssets(text, extension, revision); }
    if (text.length >= MAX_CHARS && !isApproved3dVendorBundle(from)) {
      throw new Error(path.relative(ROOT, from) + ' hat ' + text.length + ' Zeichen (weniger als ' + MAX_CHARS + ' erforderlich)');
    }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
    return;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, sourceContent(from));
}

function listFiles(dir, base) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  }).sort();
}

function buildInto(target, receiver) {
  releaseIdentity(ROOT);
  const revisions = releaseRevision();
  copyChecked(path.join(BACKEND, 'main.js'), path.join(target, 'main.js'));
  copyChecked(path.join(BACKEND, 'app.config'), path.join(target, 'app.config'));
  ['ChessBoard.js', 'ChessMoves.js', 'ChessExecution.js', 'ChessStatus.js', 'ChessNotation.js'].forEach((file) => {
    const source = path.join(BACKEND, 'games', 'schach', 'shared', file);
    if (fs.existsSync(source)) { copyChecked(source, path.join(target, 'www', 'games', 'schach', 'app', 'rules', file)); }
  });
  MODULE_DIRS.forEach((name) => {
    const moduleDir = path.join(BACKEND, name);
    if (!fs.existsSync(moduleDir)) { return; }
    listFiles(moduleDir, BACKEND).forEach((file) => {
      if (file === 'core/HogAssetRevision.js') {
        copyChecked(path.join(BACKEND, file), path.join(target, 'server', file));
        fs.writeFileSync(path.join(target, 'server', file), "// Generiert vom Build.\nvar HOG_ASSET_REVISIONS = " + JSON.stringify(revisions) + ";\nvar HOG_ASSET_REVISION = HOG_ASSET_REVISIONS.default;\n");
      } else if (file === 'core/HogBugReportDelivery.js') {
        const destination = path.join(target, 'server', file), header = "// Lokale Auslieferungskonfiguration. Nicht in Projektquellen ablegen.\nvar HOG_BUG_RECEIVER_DEFAULT = " + JSON.stringify(receiver) + ";\n";
        copyChecked(path.join(BACKEND, file), destination);
        fs.writeFileSync(destination, header + fs.readFileSync(destination, 'utf8'));
      } else {
        copyChecked(path.join(BACKEND, file), path.join(target, 'server', file));
      }
    });
  });
  listFiles(CLIENT, CLIENT).filter((file) => file.indexOf('games/schach/client/') !== 0 && file.indexOf('games/knuddelturm/client/') !== 0 && isReleasedClientFile(file)).forEach((file) => {
    const revision = revisionForFile(file, revisions), destination = path.join(target, 'www', path.extname(file) === '.html' ? releasedHtmlPath(file, revision) : file);
    copyChecked(path.join(CLIENT, file), destination, revision);
  });
  clientRuntimeModules().forEach((module) => {
    copyChecked(path.join(BACKEND, module.source), path.join(target, 'www', module.target));
  });
  writeReleaseMetadata(ROOT, target);
}

function sameTrees(a, b) {
  const left = listFiles(a, a);
  const right = fs.existsSync(b) ? listFiles(b, b) : [];
  if (left.join('|') !== right.join('|')) { return false; }
  return left.every((f) => fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f))));
}

function removeUnexpectedFiles(target, source) {
  const expected = new Set(listFiles(source, source));
  listFiles(target, target).filter((file) => !expected.has(file)).forEach((file) => retireDistFile(path.join(target, file)));
}

function retireDistFile(file) {
  if (!fs.existsSync(file)) return;
  const relative = path.relative(DIST, path.resolve(file));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || fs.lstatSync(file).isSymbolicLink()) {
    throw new Error('Ungültiger veralteter Auslieferungspfad.');
  }
  const parked = path.join(BUILD, 'hog-discard-' + crypto.randomUUID());
  fs.renameSync(file, parked);
  try { recycleBuild(parked); } catch (error) {
    if (fs.existsSync(parked)) fs.renameSync(parked, file);
    throw error;
  }
}

function copyChangedFiles(source, target) {
  listFiles(source, source).forEach((file) => {
    const from = path.join(source, file);
    const to = path.join(target, file);
    if (fs.existsSync(to) && fs.readFileSync(from).equals(fs.readFileSync(to))) { return; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    try {
      fs.copyFileSync(from, to);
    } catch (error) {
      if (error.code !== 'UNKNOWN') { throw error; }
      // Windows-CopyFile kann trotz les-/schreibbarer Dateien scheitern.
      // Dieselben Bytes stattdessen vollständig vorbereiten und atomar ersetzen.
      const pending = to + '.hog-copy-' + process.pid;
      try {
        fs.writeFileSync(pending, fs.readFileSync(from), { flag: 'wx' });
        fs.renameSync(pending, to);
      } finally {
        retireDistFile(pending);
      }
    }
  });
}

function syncDistInPlace(staged, backup) {
  fs.cpSync(DIST, backup, { recursive: true });
  try {
    // Manche WebApp-Assets bleiben im laufenden Emulator unter Windows gemappt.
    // Bytegleiche Dateien werden deshalb nicht unnötig erneut geöffnet oder ersetzt.
    copyChangedFiles(staged, DIST);
    removeUnexpectedFiles(DIST, staged);
  } catch (error) {
    copyChangedFiles(backup, DIST);
    removeUnexpectedFiles(DIST, backup);
    removeBuildTemporary(backup);
    throw error;
  }
  removeBuildTemporary(backup);
}

function replaceDist(tmp) {
  const backup = path.join(BUILD, 'hog-backup-' + crypto.randomUUID());
  if (!fs.existsSync(DIST)) {
    fs.renameSync(tmp, DIST);
    return;
  }
  // Der Uploader überwacht den bestehenden dist-Pfad. Ein Umbenennen des
  // Ordners ersetzt dessen Watch-Handle und kann Änderungen unsichtbar machen.
  // Der vollständig vorbereitete Stand wird daher atomar je Datei synchronisiert.
  syncDistInPlace(tmp, backup);
  removeBuildTemporary(tmp);
}

function removeBuildTemporary(directory) {
  const relative = path.relative(BUILD, path.resolve(directory));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Ungültiger temporärer Buildpfad.');
  }
  recycleBuild(directory);
}

function main() {
  fs.mkdirSync(BUILD, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(BUILD, 'hog-dist-'));
  try {
    // Konfigurationsfehler vor Bundle-Erzeugung und jeder Änderung an dist/ melden.
    releaseIdentity(ROOT);
    const receiver = loadBugReceiver(ROOT);
    preparedSources = preparePlayerNews(ROOT, GAME_PACKAGES);
    const chessBuild = path.join(ROOT, 'project', 'tools', 'buildChessThree.js');
    if (fs.existsSync(chessBuild) && fs.existsSync(path.join(CLIENT, 'games', 'schach', 'client', 'entry.js'))) {
      childProcess.execFileSync(process.execPath, [chessBuild], { stdio:'inherit' });
    }
    const towerBuild = path.join(ROOT, 'project', 'tools', 'buildKnuddelturmThree.js');
    if (fs.existsSync(towerBuild) && fs.existsSync(path.join(CLIENT, 'games', 'knuddelturm', 'client', 'entry.js'))) {
      childProcess.execFileSync(process.execPath, [towerBuild], { stdio:'inherit' });
    }
    buildInto(tmp, receiver);
    const manifest = listFiles(tmp, tmp);
    inspectDist(tmp, manifest, receiver, APPROVED_3D_VENDOR_BUNDLES);
    if (process.argv.includes('--check')) {
      if (!sameTrees(tmp, DIST)) { throw new Error('dist/ weicht vom frischen Build ab (npm run build --prefix project/hall-of-games/project)'); }
      writeManifest(manifest);
      console.log('dist/ entspricht dem frischen Build.');
      return;
    }
    fs.mkdirSync(path.dirname(DIST), { recursive: true });
    writeManifest(manifest);
    replaceDist(tmp);
    console.log('dist/ gebaut: ' + manifest.length + ' Dateien. Internes FTP-Manifest: build/hall-of-games/ftp-manifest.txt');
  } catch (error) {
    console.error('Build fehlgeschlagen: ' + error.message);
    process.exitCode = 1;
  } finally {
    removeBuildTemporary(tmp);
  }
}

function writeManifest(files) {
  const destination = path.join(BUILD, 'ftp-manifest.txt');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, files.join('\n') + '\n');
}

main();
