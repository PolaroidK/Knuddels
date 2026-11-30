// Erzeugt den vollständigen FTP-Stand aus project/src, ohne dist bei Fehlern zu leeren.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { recycleBuild } = require('./recycleBuild');
const { AREA: ROOT, BUILD, DIST } = require('./areaPaths');

const SOURCE = path.join(ROOT, 'project', 'src');
const BACKEND = path.join(SOURCE, 'backend');
const CLIENT = path.join(SOURCE, 'client');
const MAX_CHARS = 9500;
const CACHEABLE = /\.(?:css|gif|jpe?g|js|png|svg|webp)(?:[?#].*)?$/i;
const TEXT_FILE = /\.(?:js|html|css|config|json|svg|txt|md)$/i;

function sourceBytes(file) {
  const bytes = fs.readFileSync(file);
  return TEXT_FILE.test(file) ? Buffer.from(bytes.toString('utf8').replace(/\r\n?/g, '\n')) : bytes;
}

function releaseMetadata() {
  const metadata = JSON.parse(fs.readFileSync(path.join(ROOT, 'project/package.json'), 'utf8'));
  const config = sourceBytes(path.join(BACKEND, 'app.config')).toString('utf8');
  const namespace = sourceBytes(path.join(BACKEND, 'core/OnlyMenNamespace.js')).toString('utf8');
  const version = /^appVersion\s*=\s*([1-9][0-9]*\.(?:0|[1-9][0-9]*))\s*$/m.exec(config);
  if (!version || (config.match(/^appVersion\s*=/gm) || []).length !== 1 ||
      metadata.version !== version[1] + '.0' || !Number.isSafeInteger(metadata.buildNumber) || metadata.buildNumber < 1 ||
      !/^autoUpdate\s*=\s*false\s*$/m.test(config) ||
      !new RegExp('^# Eigene Buildnummer: ' + metadata.buildNumber + ';', 'm').test(config) ||
      !new RegExp("version:\\s*'" + version[1].replace('.', '\\.') + "'").test(namespace) ||
      !new RegExp('buildNumber:\\s*' + metadata.buildNumber + '(?:\\s*[,}])').test(namespace)) {
    throw new Error('App-Version X.X, npm-Version, positive Buildnummer, Namespace und autoUpdate=false müssen übereinstimmen.');
  }
  return { schema: 1, version: version[1], buildNumber: metadata.buildNumber };
}

function files(root, base) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(root, entry.name);
    return entry.isDirectory() ? files(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  }).sort();
}

function revision() {
  const hash = crypto.createHash('sha256');
  files(SOURCE, SOURCE).forEach((file) => hash.update(file).update(sourceBytes(path.join(SOURCE, file))));
  return 'r' + hash.digest('hex').slice(0, 12);
}

function cacheUrl(url, value) {
  if (!CACHEABLE.test(url) || /^(?:[a-z]+:|\/\/|#)/i.test(url)) return url;
  return url + (url.includes('?') ? '&' : '?') + 'v=' + value;
}

function rewrite(text, extension, value) {
  if (extension === '.html') return text.replace(/\b(?:href|src)=(['"])([^'"]+)\1/g, (all, quote, url) => all.replace(url, cacheUrl(url, value)));
  if (extension === '.css') return text.replace(/url\((['"]?)([^'")]+)\1\)/g, (all, quote, url) => 'url(' + quote + cacheUrl(url, value) + quote + ')');
  return text;
}

function copy(from, to, value) {
  const extension = path.extname(from).toLowerCase();
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (TEXT_FILE.test(from)) {
    const text = rewrite(sourceBytes(from).toString('utf8'), extension, value);
    if (text.length > MAX_CHARS) throw new Error(path.relative(ROOT, from) + ' hat ' + text.length + ' Zeichen (maximal ' + MAX_CHARS + ').');
    fs.writeFileSync(to, text);
  } else fs.copyFileSync(from, to);
}

function buildInto(target) {
  const release = releaseMetadata();
  const value = revision();
  copy(path.join(BACKEND, 'main.js'), path.join(target, 'main.js'), value);
  copy(path.join(BACKEND, 'app.config'), path.join(target, 'app.config'), value);
  fs.mkdirSync(path.join(target, 'server', 'core'), { recursive: true });
  fs.writeFileSync(path.join(target, 'server', 'core', 'OnlyMenAssetRevision.js'), "// Vom Build erzeugt.\nvar OM_ASSET_REVISION = '" + value + "';\n");
  files(BACKEND, BACKEND).filter((file) => file !== 'main.js' && file !== 'app.config').forEach((file) => copy(path.join(BACKEND, file), path.join(target, 'server', file), value));
  files(CLIENT, CLIENT).forEach((file) => {
    const output = path.extname(file) === '.html' ? file.replace(/\.html$/, '.' + value + '.html') : file;
    copy(path.join(CLIENT, file), path.join(target, 'www', output), value);
  });
  const descriptor = 'server/core/OnlyMenRelease.js';
  release.files = files(target, target).concat(descriptor).sort();
  const probe = '// Vom Build erzeugte Versions- und Dateiprobe; lädt keine Fachmodule.\n' +
    'if (typeof OnlyMenReleaseProbe === "function") { OnlyMenReleaseProbe(' + JSON.stringify(release) + '); }\n';
  if (probe.length > MAX_CHARS) throw new Error('Versionsprobe überschreitet die Auslieferungsgrenze.');
  fs.writeFileSync(path.join(target, descriptor), probe);
}

function sameTrees(left, right) {
  const a = files(left, left), b = fs.existsSync(right) ? files(right, right) : [];
  return a.join('|') === b.join('|') && a.every((file) => fs.readFileSync(path.join(left, file)).equals(fs.readFileSync(path.join(right, file))));
}

function replaceDist(staged) {
  const backup = path.join(BUILD, 'previous-' + crypto.randomUUID());
  if (fs.existsSync(DIST)) fs.renameSync(DIST, backup);
  try { fs.renameSync(staged, DIST); }
  catch (error) { if (fs.existsSync(backup) && !fs.existsSync(DIST)) fs.renameSync(backup, DIST); throw error; }
  removeTemporary(backup);
}

function removeTemporary(directory) {
  const relative = path.relative(BUILD, path.resolve(directory));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Ungültiger temporärer Buildpfad.');
  recycleBuild(directory);
}

function main() {
  fs.mkdirSync(BUILD, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(BUILD, 'onlymen-dist-'));
  try {
    buildInto(temporary);
    if (process.argv.includes('--check')) {
      if (!sameTrees(temporary, DIST)) throw new Error('dist/ weicht vom frischen Build ab. Bitte npm run build --prefix project in der Bereichswurzel project/only-men ausführen.');
      console.log('dist/ entspricht dem frischen Build.');
      return;
    }
    replaceDist(temporary);
    console.log('dist/ gebaut (' + files(DIST, DIST).length + ' Dateien, ' + revision() + ').');
  } catch (error) {
    console.error('Build oder Bereinigung fehlgeschlagen: ' + error.message);
    process.exitCode = 1;
  } finally { removeTemporary(temporary); }
}

main();
