// Entdeckt Tests unabhängig von Shell-Globs und hält die langsame Abnahme getrennt.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const { AREA_ROOT: ROOT, BUILD_ROOT } = require('./areaPaths');
const ACCEPTANCE = ['backend/pool-acceptance.test.js'];
const BUILD_TESTS = ['tools/bug-receiver-config.test.js', 'tools/build-dist.test.js', 'tools/build-line-endings.test.js', 'tools/recycle-build.test.js', 'tools/player-news.test.js', 'tools/cache-dependencies.test.js', 'tools/cache-runtime.test.js', 'tools/three-bundles.test.js', 'backend/hog-asset-revisions.test.js'];

function discoverTests(root = ROOT, acceptance = false) {
  const base = path.join(root, 'project/tests');
  function visit(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) { return visit(file); }
      return entry.name.endsWith('.test.js') ? [path.relative(base, file).split(path.sep).join('/')] : [];
    });
  }
  const all = visit(base).sort();
  ACCEPTANCE.forEach((file) => {
    if (!all.includes(file)) { throw new Error('Getrennte Abnahmedatei fehlt: ' + file); }
  });
  return all.filter((file) => ACCEPTANCE.includes(file) === acceptance).map((file) => 'project/tests/' + file);
}

function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => !['--list', '--acceptance', '--build'].includes(arg)) || (args.includes('--acceptance') && args.includes('--build'))) {
    throw new Error('Aufruf: node project/hall-of-games/project/tools/runTests.js [--list] [--acceptance | --build]');
  }
  const files = args.includes('--build') ? BUILD_TESTS.map(file => 'project/tests/' + file) : discoverTests(ROOT, args.includes('--acceptance'));
  if (!files.length) { throw new Error('Keine Testdateien gefunden.'); }
  if (args.includes('--list')) { console.log(files.join('\n')); return; }
  console.log((args.includes('--acceptance') ? 'Getrennte Abnahme' : args.includes('--build') ? 'Build-Verträge' : 'Reguläre Tests') + ': ' + files.length + ' Testdateien.');
  const temporary = path.join(BUILD_ROOT, 'test-temp');
  fs.mkdirSync(temporary, { recursive: true });
  const env = { ...process.env, TEMP: temporary, TMP: temporary, TMPDIR: temporary };
  // Auch die Prüfung dieses Werkzeugs muss einen eigenständigen Testlauf starten.
  delete env.NODE_TEST_CONTEXT;
  const child = spawn(process.execPath, ['--test', ...files], { cwd: ROOT, env, stdio: 'inherit' });
  child.on('error', (error) => { console.error('Teststart fehlgeschlagen: ' + error.message); process.exitCode = 1; });
  child.on('exit', (code) => { process.exitCode = code === 0 ? 0 : 1; });
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { discoverTests };
