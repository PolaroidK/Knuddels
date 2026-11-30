const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { recycleBuild } = require('./recycleBuild');
const { BUILD: buildRoot } = require('./areaPaths');

fs.mkdirSync(buildRoot, { recursive: true });
const temporary = fs.mkdtempSync(path.join(buildRoot, 'onlymen-line-endings-'));
const fixtures = [
  ['backend/main.js', 'var App = {};\n'],
  ['backend/app.config', 'appName = OnlyMen\nappVersion = 1.0\n# Eigene Buildnummer: 1; Testfixture\nautoUpdate = false\n'],
  ['backend/core/OnlyMenNamespace.js', "var OM = {version: '1.0', buildNumber: 1};\n"],
  ['client/index.html', '<script src="app.js"></script>\n'],
  ['client/app.js', 'var value = 1;\n'],
  ['client/style.css', 'body { color: white; }\n'],
];
const binary = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 255]);
// Die Testkopie bildet das Monorepo nach: Bereichswurzel project/only-men, Ausgaben unter build/only-men.
const area = path.join(temporary, 'project', 'only-men');
const fixtureDist = path.join(temporary, 'build', 'only-men', 'dist');
try {
  const builder = path.join(area, 'project', 'tools', 'buildDist.js');
  fs.mkdirSync(path.dirname(builder), { recursive: true });
  for (const name of ['buildDist.js', 'recycleBuild.js', 'areaPaths.js']) fs.copyFileSync(path.join(__dirname, name), path.join(path.dirname(builder), name));
  fs.writeFileSync(path.join(area, 'project/package.json'), JSON.stringify({ version: '1.0.0', buildNumber: 1 }));
  function build(crlf) {
    for (const [name, text] of fixtures) {
      const file = path.join(area, 'project', 'src', name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, crlf ? text.replace(/\n/g, '\r\n') : text);
    }
    fs.writeFileSync(path.join(area, 'project', 'src', 'client', 'image.png'), binary);
    execFileSync(process.execPath, [builder], { stdio: 'pipe' });
    const dist = fixtureDist;
    const names = fs.readdirSync(path.join(dist, 'www')).sort();
    return JSON.stringify({ names, revision: fs.readFileSync(path.join(dist, 'server', 'core', 'OnlyMenAssetRevision.js'), 'utf8'),
      contents: names.map(name => fs.readFileSync(path.join(dist, 'www', name)).toString('base64')) });
  }
  assert.equal(build(false), build(true), 'LF und CRLF müssen dieselben Dateien und Cache-Kennungen erzeugen.');
  assert.deepEqual(fs.readFileSync(path.join(fixtureDist, 'www', 'image.png')), binary, 'Binärdateien bleiben unverändert.');
  const previous = fs.readFileSync(path.join(fixtureDist, 'server/core/OnlyMenAssetRevision.js'));
  fs.writeFileSync(path.join(area, 'project/src/backend/main.js'), 'x'.repeat(9501));
  assert.throws(() => execFileSync(process.execPath, [builder], { stdio: 'pipe' }), 'Ein ungültiger Build schlägt fehl.');
  assert.deepEqual(fs.readFileSync(path.join(fixtureDist, 'server/core/OnlyMenAssetRevision.js')), previous, 'Der letzte vollständige FTP-Stand bleibt bei einem Buildfehler erhalten.');
  assert.deepEqual(fs.readdirSync(path.join(temporary, 'build', 'only-men')), ['dist'], 'Temporäre Kandidaten werden nach Erfolg und Fehler entfernt.');
  assert.deepEqual(fs.readdirSync(area).sort(), ['project'], 'Der Build schreibt nichts in die Bereichswurzel.');
  build(false);
  const goodPackage = fs.readFileSync(path.join(area, 'project/package.json'));
  for (const invalid of [{ version: '1.0.0', buildNumber: 0 }, { version: '1.1.0', buildNumber: 1 }, { version: '1.0.0', buildNumber: 2 }]) {
    fs.writeFileSync(path.join(area, 'project/package.json'), JSON.stringify(invalid));
    assert.throws(() => execFileSync(process.execPath, [builder], { stdio: 'pipe' }), 'Inkonsistente oder ungültige Versionsmetadaten dürfen keine Auslieferung erzeugen.');
    assert.deepEqual(fs.readFileSync(path.join(fixtureDist, 'server/core/OnlyMenAssetRevision.js')), previous);
  }
  fs.writeFileSync(path.join(area, 'project/package.json'), goodPackage);
  console.log('Build ist unabhängig von LF/CRLF; Binärdateien bleiben unverändert.');
} finally {
  const resolved = path.resolve(temporary);
  if (!resolved.startsWith(buildRoot + path.sep) || !path.basename(resolved).startsWith('onlymen-line-endings-')) {
    throw new Error('Unerwarteter temporärer Testpfad.');
  }
  recycleBuild(resolved);
}
