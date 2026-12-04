// Stufe 1: Build-Vertrag an einer isolierten Monorepo-Fixture unter build/only-men/test-temp/ und
// Auslieferungsregeln des gebauten Stands (Voraussetzung für den zweiten Teil: npm run build).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { areaPaths, tempDir } = require('../../../tools/testing/paths.cjs');

const { areaRoot, repositoryRoot, distRoot } = areaPaths('only-men');
const sources = [
  ['backend/main.js', 'var App = {};\n'],
  ['backend/app.config', 'appName = OnlyMen\nappVersion = 1.0\n# Eigene Buildnummer: 1; Testfixture\nautoUpdate = false\n'],
  ['backend/core/OnlyMenNamespace.js', "var OM = {version: '1.0', buildNumber: 1};\n"],
  ['client/index.html', '<script src="app.js"></script>\n'],
  ['client/app.js', 'var value = 1;\n'],
  ['client/style.css', 'body { color: white; }\n'],
];
const binary = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 255]);

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function files(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(root, entry.name);
    return entry.isDirectory() ? files(file) : [file];
  }).sort();
}

// Die Fixture bildet das Monorepo nach: Bereichswurzel project/only-men, Ausgaben unter build/only-men.
function fixture(t) {
  const root = tempDir('only-men', { t, prefix: 'build-' });
  const area = path.join(root, 'project', 'only-men');
  write(path.join(area, 'tools/build-dist.js'), fs.readFileSync(path.join(areaRoot, 'tools/build-dist.js')));
  for (const file of ['testing/paths.cjs', 'userapp-dist.cjs']) {
    write(path.join(root, 'project/tools', file), fs.readFileSync(path.join(repositoryRoot, 'project/tools', file)));
  }
  write(path.join(area, 'package.json'), JSON.stringify({ version: '1.0', buildNumber: 1 }));
  const dist = path.join(root, 'build', 'only-men', 'dist');
  return {
    area, dist,
    sources(crlf) {
      for (const [name, text] of sources) write(path.join(area, 'src', name), crlf ? text.replace(/\n/g, '\r\n') : text);
      write(path.join(area, 'src/client/image.png'), binary);
    },
    build: () => spawnSync(process.execPath, [path.join(area, 'tools/build-dist.js')], { encoding: 'utf8' }),
    snapshot: () => JSON.stringify(files(dist).map(file => [path.relative(dist, file), fs.readFileSync(file).toString('base64')])),
  };
}

test('LF und CRLF ergeben denselben Stand; ein fehlerhafter Build erhält den letzten Stand und räumt Kandidaten auf', t => {
  const f = fixture(t);
  f.sources(false); assert.equal(f.build().status, 0);
  const lf = f.snapshot();
  f.sources(true); assert.equal(f.build().status, 0);
  assert.equal(f.snapshot(), lf, 'LF und CRLF müssen dieselben Dateien und Cache-Kennungen erzeugen.');
  assert.deepEqual(fs.readFileSync(path.join(f.dist, 'www/image.png')), binary, 'Binärdateien bleiben unverändert.');
  fs.writeFileSync(path.join(f.area, 'src/backend/main.js'), 'x'.repeat(9501));
  assert.notEqual(f.build().status, 0, 'Eine Datei über 9 500 Zeichen lässt den Build scheitern.');
  assert.equal(f.snapshot(), lf, 'Der letzte vollständige FTP-Stand bleibt erhalten.');
  assert.deepEqual(fs.readdirSync(path.dirname(f.dist)), ['dist'], 'Temporäre Kandidaten werden entfernt.');
  assert.deepEqual(fs.readdirSync(f.area).sort(), ['package.json', 'src', 'tools'], 'Der Build schreibt nichts in die Bereichswurzel.');
});

test('inkonsistente Versionsmetadaten verhindern jede Auslieferung', t => {
  const f = fixture(t);
  f.sources(false); assert.equal(f.build().status, 0);
  const built = f.snapshot();
  for (const invalid of [{ version: '1.0', buildNumber: 0 }, { version: '1.1', buildNumber: 1 }, { version: '1.0', buildNumber: 2 }, { version: '1.0.0', buildNumber: 1 }]) {
    fs.writeFileSync(path.join(f.area, 'package.json'), JSON.stringify(invalid));
    assert.notEqual(f.build().status, 0, JSON.stringify(invalid));
    assert.equal(f.snapshot(), built);
  }
});

test('der gebaute Stand ist UTF-8 ohne BOM, parsebar und lädt nur vorhandene Ressourcen mit Cache-Kennung', () => {
  assert.ok(fs.existsSync(path.join(distRoot, 'main.js')), `Gebauter Stand fehlt: ${distRoot} (vorher npm run build).`);
  for (const file of files(distRoot).filter(name => /\.(?:js|css|html|config)$/.test(name))) {
    const bytes = fs.readFileSync(file), text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    assert.ok(!(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf), `BOM: ${file}`);
    if (file.endsWith('.js')) new vm.Script(text, { filename: file });
    if (!file.endsWith('.html')) continue;
    assert.match(file, /\.r[a-f0-9]{12}\.html$/);
    for (const [, url] of text.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      if (/^(?:[a-z]+:|\/\/|#)/i.test(url)) continue;
      assert.ok(fs.existsSync(path.resolve(path.dirname(file), url.split(/[?#]/)[0])), `${file}: ${url} fehlt`);
      assert.match(url, /[?&]v=r[a-f0-9]{12}/, `Cache-Kennung fehlt: ${url}`);
    }
  }
});
