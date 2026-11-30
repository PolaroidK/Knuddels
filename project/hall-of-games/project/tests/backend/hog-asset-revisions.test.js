const test = require('node:test');
const assert = require('node:assert');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { recycleBuild } = require('../../tools/recycleBuild');
const { BUILD_ROOT: buildRoot } = require('../../tools/areaPaths');
fs.mkdirSync(buildRoot, { recursive: true });

test('wählt die Cache-Revision anhand des geöffneten Spielpakets', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogNamespace.js'), 'utf8');
  const context = { HOG_ASSET_REVISION: 'r-shell', HOG_ASSET_REVISIONS: { default: 'r-shell', games: { billiard: 'r-pool', knuddelkaestchen: 'r-boxes' } }, HTMLFile: function (file, data) { this.file = file; this.data = data; } };
  vm.runInNewContext(source, context, { filename: 'HogNamespace.js' });
  assert.equal(context.HOG.core.assetPath('games/billiard/index.html'), 'games/billiard/index.r-pool.html');
  assert.equal(context.HOG.core.assetPath('games/knuddelkaestchen/index.html'), 'games/knuddelkaestchen/index.r-boxes.html');
  assert.equal(context.HOG.core.assetPath('menu.html'), 'menu.r-shell.html');
  assert.equal(context.HOG.core.htmlFile('games/billiard/index.html').data.assetRevision, 'r-pool');
});

function write(root, file, content) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function buildRevisions(root) {
  write(root, 'project/package.json', JSON.stringify({ version: '1.0.0', buildNumber: 1 }));
  write(root, 'project/src/backend/app.config', 'appName = HOG\nappVersion = 1.0\nautoUpdate = false\n// Eigene Buildnummer: 1 (Test)\n');
  write(root, 'project/src/backend/core/HogNamespace.js', "var HOG = { version: '1.0', buildNumber: 1 };\n");
  const generated = path.join(root, '..', '..', 'build', 'hall-of-games', 'dist', 'server', 'core', 'HogAssetRevision.js');
  const config = path.join(root, 'project', 'config', 'game-packages.js');
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.copyFileSync(path.resolve(__dirname, '..', '..', 'config', 'game-packages.js'), config);
  // Das echte Manifest enthält auch gespiegelte Laufzeitmodule weiterer Spielpakete.
  // Kleine neutrale Quellen halten die Fixture vollständig, ohne Originalspiele zu verändern.
  Object.values(require(config)).forEach((entry) => {
    (entry.clientRuntimeModules || []).forEach((module) => {
      const source = 'project/src/backend/' + module.source;
      if (!fs.existsSync(path.join(root, source))) { write(root, source, '// Isoliertes Laufzeitmodul.\n'); }
    });
  });
  ['cacheRevisions.js', 'buildPlayerNews.js', 'bugReceiverConfig.js', 'distInspection.js', 'buildReleaseMetadata.js', 'recycleBuild.js', 'areaPaths.js'].forEach((file) => {
    fs.copyFileSync(path.resolve(__dirname, '../../tools', file), path.join(root, 'project/tools', file));
  });
  write(root, 'project/src/backend/core/HogBugReportDelivery.js', '// Isolierte Build-Testquelle.\n');
  const env = { ...process.env, CI: 'true', HOG_BUG_RECEIVER_JSON: JSON.stringify({ workerUrl: 'https://revision-test.workers.dev', submitToken: 'revision-test-'.repeat(3) }) };
  delete env.HOG_BUG_RECEIVER_CONFIG;
  childProcess.execFileSync(process.execPath, ['project/tools/buildDist.js'], { cwd: root, stdio: 'pipe', env });
  return JSON.parse(fs.readFileSync(generated, 'utf8').match(/HOG_ASSET_REVISIONS = (\{.*\});/)[1]);
}

test('ändert eine Billard-Datei ohne die Knuddelkästchen-Revision zu erneuern', () => {
  // Fixture als eigenes Monorepo: Ausgaben landen unter <Fixture>/build/hall-of-games.
  const repositoryFixture = fs.mkdtempSync(path.join(buildRoot, 'hog-package-revision-')), root = path.join(repositoryFixture, 'project', 'hall-of-games');
  try {
    fs.mkdirSync(path.join(root, 'project', 'tools'), { recursive: true });
    fs.copyFileSync(path.resolve(__dirname, '..', '..', 'tools', 'buildDist.js'), path.join(root, 'project', 'tools', 'buildDist.js'));
    write(root, 'project/src/backend/main.js', 'var App = {};');
    write(root, 'project/src/backend/app.config', 'config');
    write(root, 'project/src/backend/core/HogAssetRevision.js', 'var HOG_ASSET_REVISION = "development";');
    write(root, 'project/src/backend/shared/pool/physics/pool-geometry.js', 'var geometry = 1;');
    write(root, 'project/src/backend/shared/pool/physics/pool-physics-core.js', 'var physics = 1;');
    write(root, 'project/src/backend/games/billiard/domain/match.js', 'var match = 1;');
    write(root, 'project/src/client/app/channel-theme.js', 'var theme = 1;');
    write(root, 'project/src/client/games/billiard/index.html', '<script src="app/render.js"></script>');
    write(root, 'project/src/client/games/billiard/app/render.js', 'var render = 1;');
    write(root, 'project/src/client/games/knuddelkaestchen/index.html', '<script src="app/boxes.js"></script>');
    write(root, 'project/src/client/games/knuddelkaestchen/app/boxes.js', 'var boxes = 1;');
    const before = buildRevisions(root);
    const htmlBefore = fs.readdirSync(path.join(repositoryFixture, 'build/hall-of-games/dist/www/games/knuddelkaestchen')).filter((file) => file.endsWith('.html'));
    write(root, 'project/src/client/games/billiard/app/render.js', 'var render = 2;');
    const after = buildRevisions(root);
    assert.notEqual(after.games.billiard, before.games.billiard);
    assert.equal(after.games.knuddelkaestchen, before.games.knuddelkaestchen);
    assert.deepEqual(fs.readdirSync(path.join(repositoryFixture, 'build/hall-of-games/dist/www/games/knuddelkaestchen')).filter((file) => file.endsWith('.html')), htmlBefore);
  } finally {
    recycleBuild(repositoryFixture);
  }
});

test('ändert ein zentrales Asset nur für sein verwendendes Spielpaket', () => {
  const repositoryFixture = fs.mkdtempSync(path.join(buildRoot, 'hog-shared-asset-revision-')), root = path.join(repositoryFixture, 'project', 'hall-of-games');
  try {
    fs.mkdirSync(path.join(root, 'project', 'tools'), { recursive: true });
    fs.copyFileSync(path.resolve(__dirname, '..', '..', 'tools', 'buildDist.js'), path.join(root, 'project', 'tools', 'buildDist.js'));
    write(root, 'project/src/backend/main.js', 'var App = {};');
    write(root, 'project/src/backend/app.config', 'config');
    write(root, 'project/src/backend/core/HogAssetRevision.js', 'var HOG_ASSET_REVISION = "development";');
    write(root, 'project/src/backend/shared/pool/physics/pool-geometry.js', 'var geometry = 1;');
    write(root, 'project/src/backend/shared/pool/physics/pool-physics-core.js', 'var physics = 1;');
    write(root, 'project/src/client/app/channel-theme.js', 'var theme = 1;');
    write(root, 'project/src/client/assets/dice/hog-classic-3d/knuffeln-classic-1.png', 'one');
    write(root, 'project/src/client/games/knuffeln/index.html', '<script src="app/render.js"></script>');
    write(root, 'project/src/client/games/knuffeln/app/render.js', 'var render = 1;');
    write(root, 'project/src/client/games/knuno/index.html', '<script src="app/render.js"></script>');
    write(root, 'project/src/client/games/knuno/app/render.js', 'var render = 1;');
    const before = buildRevisions(root);
    write(root, 'project/src/client/assets/dice/hog-classic-3d/knuffeln-classic-1.png', 'two');
    const after = buildRevisions(root);
    assert.notEqual(after.games.knuffeln, before.games.knuffeln);
    assert.equal(after.games.knuno, before.games.knuno);
  } finally {
    recycleBuild(repositoryFixture);
  }
});
