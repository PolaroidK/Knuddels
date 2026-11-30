const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const esbuild = require('esbuild');
const THREE = require('three');

const root = path.resolve(__dirname, '../..');
const bundles = [
  { game: 'schach', file: 'hog-chess-three.js', global: 'HogChessThreeBundle', api: 'HogChessThree' },
  { game: 'knuddelturm', file: 'hog-knuddelturm-three.js', global: 'HogKnuddelturmThreeBundle', api: 'HogTowerThree' }
];

for (const bundle of bundles) {
  test(bundle.game + ': 3D-Bundle ist reproduzierbar und stellt seine Browser-API bereit', () => {
    const folder = path.join(root, 'src/client/games', bundle.game);
    const options = {
      entryPoints: [path.join(folder, 'client/entry.js')],
      outfile: path.join(folder, 'app/vendor', bundle.file),
      bundle: true, format: 'iife', globalName: bundle.global,
      target: ['es2018'], minify: true, legalComments: 'none', write: false,
      metafile: true
    };
    const first = esbuild.buildSync(options);
    const second = esbuild.buildSync(options);
    assert.equal(first.errors.length, 0);
    assert.equal(first.warnings.length, 0);
    assert.equal(first.outputFiles.length, 1, 'Keine zusätzlichen Auslieferungsdateien');
    const code = first.outputFiles[0].contents;
    assert.deepEqual(code, second.outputFiles[0].contents);
    assert.deepEqual(Buffer.from(code), fs.readFileSync(options.outfile), 'Getracktes Bundle entspricht der festgelegten Werkzeugversion');
    assert.ok(Object.keys(first.metafile.inputs).some(file => /three[\\/]build[\\/]three\.module\.js$/.test(file)));
    const context = { window: {} };
    vm.runInNewContext(first.outputFiles[0].text, context, { timeout: 5000 });
    assert.equal(context.window[bundle.api].revision, THREE.REVISION);
    assert.equal(typeof context.window[bundle.api].create, 'function');
  });
}
