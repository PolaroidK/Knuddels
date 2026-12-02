const { recycleBuild } = require('../../tools/recycleBuild');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const temporary = path.join(require('../../tools/areaPaths').BUILD_ROOT, 'test-temp');
fs.mkdirSync(temporary, { recursive: true });
const { execFileSync } = require('node:child_process');

test('Git liefert Buildquellen bei LF- und CRLF-Checkout identisch; Medien bleiben bytegleich', (t) => {
  const root = fs.mkdtempSync(path.join(temporary, 'hog-line-endings-'));
  t.after(() => recycleBuild(root));
  const source = path.join(root, 'repository');
  fs.mkdirSync(source);
  fs.copyFileSync(path.resolve(__dirname, '../../../.gitattributes'), path.join(source, '.gitattributes'));
  const text = '// Grüße aus Köln.\nvar text = "äöüß";\n';
  const image = Buffer.from([137, 80, 78, 71, 0, 13, 10, 255]);
  for (const folder of ['project/src/backend', 'project/src/client']) {
    fs.mkdirSync(path.join(source, folder), { recursive: true });
    fs.writeFileSync(path.join(source, folder, 'sample.js'), text);
    fs.writeFileSync(path.join(source, folder, 'sample.png'), image);
  }
  const git = (args) => execFileSync('git', args, { cwd: source, stdio: 'pipe' });
  git(['init', '-q']);
  git(['-c', 'core.autocrlf=false', 'add', '.']);
  for (const autocrlf of ['false', 'true']) {
    const target = path.join(root, 'checkout-' + autocrlf);
    fs.mkdirSync(target);
    git(['-c', 'core.autocrlf=' + autocrlf, 'checkout-index', '--all', '--prefix=' + target.replace(/\\/g, '/') + '/']);
    for (const folder of ['project/src/backend', 'project/src/client']) {
      assert.equal(fs.readFileSync(path.join(target, folder, 'sample.js'), 'utf8'), text);
      assert.deepEqual(fs.readFileSync(path.join(target, folder, 'sample.png')), image);
    }
  }
});
