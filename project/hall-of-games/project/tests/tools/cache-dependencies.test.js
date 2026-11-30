const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cacheRevisions, dependencies } = require('../../tools/cacheRevisions');
const packages = require('../../config/game-packages');
const root = path.resolve(__dirname, '../../src');

function sources(folder, scope) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name), key = scope + '/' + entry.name;
    return entry.isDirectory() ? sources(file, key) : [{ file, key }];
  });
}

const client = sources(path.join(root, 'client'), 'client');
const backend = sources(path.join(root, 'backend'), 'backend');
const ids = Object.keys(packages).filter((id) => id !== 'shared').sort();
function revisions(changed = '', manifest = packages) {
  // Isoliertes Inhaltsmodell: gleiche Pfade, nur der gewählte Inhalt verändert.
  // Insbesondere geschützte Billard-Originale bleiben unberührt.
  return cacheRevisions(client, backend, manifest, (file) => file + (file.endsWith(path.normalize(changed)) && changed ? '\nÄnderung' : ''));
}
function actionConsumers(name) {
  return ids.filter(id => client.some(entry => entry.key.startsWith('client/games/' + id + '/') && entry.key.endsWith('.js') && fs.readFileSync(entry.file, 'utf8').includes("'" + name + "'")));
}
const baseline = revisions();
function affected(file) {
  const after = revisions(file);
  return ids.filter((id) => baseline.games[id] !== after.games[id]);
}
function consumers(resource) {
  return ids.filter((id) => fs.readFileSync(path.join(root, 'client/games', id, 'index.html'), 'utf8').includes('../../' + resource));
}

test('Soundmodule und Aufnahmen erneuern ausschließlich ihre tatsächlichen Spielverbraucher', () => {
  for (const file of ['app/hog-sound.js', 'app/hog-sound-catalog.js', 'app/hog-game-sounds.js', 'app/hog-defeat.js']) {
    assert.deepEqual(affected('client/' + file), consumers(file), file);
  }
  for (const name of ['card-play', 'card-draw', 'card-shuffle', 'piece-place', 'piece-capture']) {
    assert.deepEqual(affected('client/assets/audio/hog-' + name + '.wav'), actionConsumers(name), name);
  }
  const dice = consumers('app/hog-dice-roll.js').concat(consumers('app/hog-dice-arena.js')).filter(id => (packages[id].assets || []).includes('assets/audio/hog-dice-roll.wav')).sort();
  assert.deepEqual(affected('client/assets/audio/hog-dice-roll.wav'), dice);
  assert.deepEqual(affected('client/assets/audio/hog-defeat.wav'), [...new Set(consumers('app/hog-game-sounds.js').concat(consumers('app/hog-defeat.js')))].sort());
  assert.ok(!affected('client/app/hog-sound.js').includes('billiard'));
});


test('Rahmen, Messung und gemeinsame Ereignismodule invalidieren genau ihre HTML-Verbraucher', () => {
  for (const file of ['app/gameFrame.js', 'app/gameViewportMetrics.js', 'styles/game-frame.css', 'styles/game-overlays.css', 'styles/game-viewport.css', 'app/game-help.js', 'app/hog-runtime-activity.js', 'app/hog-state-sync.js', 'app/hog-resign-confirmation.js', 'app/hog-victory-overlay.js']) {
    assert.deepEqual(affected('client/' + file), consumers(file), file);
  }
  assert.ok(!affected('client/app/hog-victory-overlay.js').includes('four-knuddel'));
  assert.ok(!affected('client/app/hog-victory-overlay.js').includes('knuffeln'));
});

test('eigene Spiele, Menü-News und Katalogmotive erneuern keine unbeteiligten Spielkennungen', () => {
  for (const id of ['billiard', 'knuddelkaestchen', 'knuffeln']) {
    assert.deepEqual(affected('client/games/' + id + '/index.html'), [id]);
  }
  assert.deepEqual(affected('client/app/menu-news.js'), []);
  assert.deepEqual(affected('client/assets/game-art/knuddelpoker-catalog-card-v1.png'), []);
  assert.notEqual(revisions('client/app/menu-news.js').default, baseline.default);
});

test('der zentrale Channel-Workaround erneuert nur den gemeinsamen Header und keine Spielpakete', () => {
  for (const file of ['client/app/hog-channel-keepalive.js', 'client/games-hub.html', 'backend/ui/HogGamesHeader.js']) {
    assert.deepEqual(affected(file), []);
    assert.notEqual(revisions(file).default, baseline.default);
  }
});

test('gemeinsame Bildfamilien und CSS-Unterressourcen folgen den tatsächlichen Nutzern', () => {
  assert.deepEqual(affected('client/assets/pool/knuddelpoker-tabletop-v2.png'), ['knuddelpoker', 'knuddelzehn']);
  assert.deepEqual(affected('client/assets/boards/navy-gold-chessboard-v1.png'), ['dame', 'schach']);
  assert.deepEqual(affected('client/assets/dice/player/knuddelkreuz-blue-1.png'), consumers('app/hog-dice3d-assets.js').filter((id) => packages[id].assets.includes('assets/dice/player/')));
  assert.ok(!affected('client/assets/dice/player/knuddelkreuz-blue-1.png').includes('knuddelnetz'), 'eigene Symbolflächen laden keine Spielerwürfel');
  assert.notEqual(revisions('client/assets/pool/billiard-table-3d-v2.jpg').default, baseline.default, 'gemeinsame CSS-Dateien benötigen frische Unterressourcen-URLs');
});

test('Kennungen sind deterministisch, doppelte Abhängigkeiten neutral und Dateipfade exakt', () => {
  assert.deepEqual(cacheRevisions(client.slice().reverse(), backend.slice().reverse(), packages, (file) => file), baseline);
  const copy = { ...packages, knuffeln: { ...packages.knuffeln, clientDependencies: packages.knuffeln.clientDependencies.concat(packages.knuffeln.clientDependencies) } };
  assert.deepEqual(revisions('', copy), baseline);
  assert.deepEqual(dependencies([{ key: 'client/app/a.js' }, { key: 'client/app/a.js.old' }], 'client', ['app/a.js']).map((s) => s.key), ['client/app/a.js']);
  assert.throws(() => cacheRevisions(client, backend, { ...packages, knuffeln: undefined }, (file) => file), /Spielpaket fehlt/);
});

function urls(text, extension) {
  const result = [];
  const pattern = extension === '.html' ? /\b(?:src|href)=["']([^"']+)["']/g : /url\(["']?([^"')]+)["']?\)|\b(?:from\s*|import\(\s*)["']([^"']+)["']/g;
  for (const match of text.matchAll(pattern)) {
    const url = (match[1] || match[2]).split(/[?#]/)[0];
    if (extension === '.js' && !/\.(?:js|json)$/.test(url)) { continue; }
    if (!/^(?:[a-z]+:|\/\/|#)/i.test(url)) { result.push(url); }
  }
  return result;
}

test('Manifest deckt geladene HTML-/CSS-/Moduldateien und ihre statischen Unterressourcen ab', () => {
  for (const id of ids) {
    const entry = packages[id];
    const declared = new Set(dependencies(client, 'client', packages.shared.clientDependencies.concat(entry.clientDependencies || [], entry.assets || [])).map((source) => source.key.slice(7)));
    const runtime = new Set((entry.clientRuntimeModules || []).map((module) => module.target));
    for (const module of entry.clientRuntimeModules || []) {
      assert.equal(dependencies(backend, 'backend', entry.backendDependencies).filter((source) => source.key === 'backend/' + module.source).length, 1, id + ': Laufzeitmodul muss in die Kennung eingehen');
    }
    const visited = new Set();
    function visit(file) {
      if (visited.has(file)) { return; }
      visited.add(file);
      if (runtime.has(file)) { return; }
      assert.ok(file.startsWith('games/' + id + '/') || declared.has(file), id + ' fehlt: ' + file);
      const absolute = path.join(root, 'client', file);
      // Der bestehende Build spiegelt eigene Backendregeln nach app/rules/.
      if (file.startsWith('games/' + id + '/app/rules/') && !fs.existsSync(absolute)) {
        assert.ok(fs.existsSync(path.join(root, 'backend/games', id, 'shared', path.basename(file))), id + ': erzeugte Regelquelle fehlt');
        return;
      }
      assert.ok(fs.existsSync(absolute), id + ' lädt fehlende Datei: ' + file);
      const extension = path.extname(file);
      if (!['.html', '.css', '.js'].includes(extension) || file.includes('/vendor/')) { return; }
      for (const url of urls(fs.readFileSync(absolute, 'utf8'), extension)) {
        visit(path.posix.normalize(path.posix.join(path.posix.dirname(file), url)));
      }
    }
    visit('games/' + id + '/index.html');
    const loadedCode = Array.from(visited).filter((file) => /\.(?:js|css)$/.test(file) && !file.startsWith('games/') && !runtime.has(file));
    const declaredCode = Array.from(declared).filter((file) => /^(?:app|styles)\//.test(file));
    assert.deepEqual(declaredCode.sort(), loadedCode.sort(), id + ': keine ungenutzten gemeinsamen Module');
  }
});
