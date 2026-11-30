const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..', '..', '..', '..');
const packages = require(path.join(root, 'project', 'config', 'game-packages.js'));
const variants = ['billiard', 'nine-ball', 'snooker', 'speedball'];
const physicsPaths = ['app/pool/pool-geometry.js', 'app/pool/pool-physics-core.js'];
const shellPaths = ['app/pool/pool-computer-shot.js', 'app/pool/pool-resign.js'];

function htmlFile(id) {
  const directory = path.join(root, '..', '..', 'build', 'hall-of-games', 'dist', 'www', 'games', id);
  const file = fs.readdirSync(directory).find((entry) => /^index\.[^.]+\.html$/.test(entry));
  assert.ok(file, id + ' benötigt eine versionierte Auslieferungsseite.');
  return path.join(directory, file);
}

test('liefert die gemeinsame Billardphysik für jede Billardvariante in den Browser aus', () => {
  variants.forEach((id) => {
    const runtime = packages[id].clientRuntimeModules || [];
    physicsPaths.forEach((target) => {
      const module = runtime.find((entry) => entry.target === target);
      assert.ok(module, id + ' deklariert ' + target + ' im Paketmanifest.');
      assert.ok(fs.existsSync(path.join(root, 'project', 'src', 'backend', module.source)), id + ' hat eine Quellphysik für ' + target + '.');
      assert.ok(fs.existsSync(path.join(root, '..', '..', 'build', 'hall-of-games', 'dist', 'www', target)), id + ' liefert ' + target + ' aus.');
      assert.match(fs.readFileSync(htmlFile(id), 'utf8'), new RegExp(target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    });
  });
});

test('lädt den vollständigen gemeinsamen Tisch-Shell-Vertrag vor game-shell.js', () => {
  variants.forEach((id) => {
    const source = path.join(root, 'project', 'src', 'client', 'games', id, 'index.html');
    const sourceHtml = fs.readFileSync(source, 'utf8');
    const distHtml = fs.readFileSync(htmlFile(id), 'utf8');
    shellPaths.forEach((target) => {
      const reference = '../../' + target;
      assert.ok(fs.existsSync(path.join(root, 'project', 'src', 'client', target)), id + ' hat ' + target + ' als Clientmodul.');
      assert.ok(sourceHtml.indexOf(reference) !== -1, id + ' lädt ' + target + '.');
      assert.ok(sourceHtml.indexOf(reference) < sourceHtml.indexOf('../../app/pool/game-shell.js'), id + ' lädt ' + target + ' vor game-shell.js.');
      assert.match(distHtml, new RegExp(target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    });
  });
});
