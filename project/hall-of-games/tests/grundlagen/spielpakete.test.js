// Stufe 1: Paketvertrag aller Spiele – contracts/game-packages.js gegen die tatsächlich geladenen Seiten – und der französische Kartensatz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../hilfen/client-dom');
const packages = require('../../contracts/game-packages.js');

const client = path.resolve(__dirname, '../../src/client');
const games = Object.keys(packages).filter(id => id !== 'shared');
const sharedApp = new Set(fs.readdirSync(path.join(client, 'app')));
const SCHACH_RULES = ['ChessBoard.js', 'ChessMoves.js', 'ChessExecution.js', 'ChessStatus.js', 'ChessNotation.js'];
// Pflichtbausteine jeder Spielseite: Channelthema mit Transport, Spielhilfe und Ergebnisszene.
const REQUIRED = ['app/channel-theme.js', 'app/game-help.js', 'app/hog-board-result.js'];

// Gemeinsame Verweise einer Seite in Ladereihenfolge, relativ zu src/client.
function references(html) {
  return [...html.matchAll(/(?:src|href)="\.\.\/\.\.\/((?:app|styles)\/[^"?#]+)"/g)].map(match => match[1]);
}

function page(id) {
  const html = fs.readFileSync(path.join(client, 'games', id, 'index.html'), 'utf8');
  return { html, loaded: references(html), own: [...html.matchAll(/src="(?:\.\/)?(app\/[^"]+)"/g)].map(match => match[1]) };
}

test('jedes Spielpaket deklariert genau die gemeinsamen Bausteine, die seine Seite lädt, und keine lokale Kopie', () => {
  const shared = packages.shared.clientDependencies;
  for (const id of games) {
    const { loaded, own } = page(id), declared = [...shared, ...packages[id].clientDependencies];
    const folders = declared.filter(entry => entry.endsWith('/'));
    const covered = file => declared.includes(file) || folders.some(folder => file.startsWith(folder));
    assert.deepEqual(loaded.filter(file => !covered(file)), [], `${id}: geladen, aber nicht deklariert`);
    assert.deepEqual(declared.filter(entry => !(entry.endsWith('/') ? loaded.some(file => file.startsWith(entry)) : loaded.includes(entry))), [], `${id}: deklariert, aber nicht geladen`);
    // Laufzeitmodule erzeugt der Build aus Backendquellen; dann muss die Quelle existieren.
    // Schach erhält seine Regelmodule per fester Kopierregel in tools/build-dist.js statt über das Manifest.
    const generated = new Map((packages[id].clientRuntimeModules || []).map(entry => [entry.target, entry.source]));
    for (const file of SCHACH_RULES) generated.set(`games/schach/app/rules/${file}`, `games/schach/shared/${file}`);
    const exists = file => generated.has(file) ? fs.existsSync(path.join(client, '../backend', generated.get(file))) : fs.existsSync(path.join(client, file));
    assert.deepEqual([...new Set(loaded)].filter(file => !exists(file)), [], `${id}: fehlende Datei`);
    assert.deepEqual(own.filter(file => !exists(`games/${id}/${file}`)), [], `${id}: fehlendes eigenes Skript`);
    assert.deepEqual(own.filter(file => sharedApp.has(path.basename(file))), [], `${id}: lokale Kopie eines gemeinsamen Bausteins`);
  }
});

test('jede Spielseite lädt die Pflichtbausteine vor ihren eigenen Skripten und ihre Ergebnisszene verweist auf vorhandene Ziele', () => {
  for (const id of games) {
    const { html, loaded } = page(id);
    assert.deepEqual(REQUIRED.filter(file => !loaded.includes(file)), [], id);
    const theme = html.indexOf('../../app/channel-theme.js'), firstOwn = html.search(/src="(?:\.\/)?app\//);
    assert.ok(firstOwn === -1 || theme < firstOwn, `${id}: Channelthema vor eigenen Skripten`);
    const document = parsePage(html), result = document.querySelector('[data-hog-result]');
    if (!result) continue;
    for (const selector of [result.getAttribute('data-hog-result'), ...(result.getAttribute('data-hog-result-actions') || '').split(',').filter(Boolean)]) {
      assert.ok(document.querySelector(selector.trim()), `${id}: ${selector}`);
    }
  }
  for (const view of fs.readdirSync(client).filter(name => name.endsWith('.html'))) {
    assert.match(fs.readFileSync(path.join(client, view), 'utf8'), /src="(?:\.\/)?app\/channel-theme\.js/, view);
  }
});

test('der französische Kartensatz bildet 52 Karten auf vorhandene Bilder ab, lässt die IDs unverändert und benennt sie deutsch', () => {
  const window = {}; vm.runInNewContext(fs.readFileSync(path.join(client, 'app/hog-french-cards.js'), 'utf8'), { window });
  const cards = window.HogFrenchCards, images = new Set();
  for (const suit of ['H', 'D', 'S', 'C']) for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']) {
    const entry = { suit, rank }, file = cards.imagePath(entry);
    assert.ok(fs.existsSync(path.join(client, 'games/knack', file)), file);
    assert.deepEqual(entry, { suit, rank }); images.add(file);
  }
  assert.equal(images.size, 52);
  for (const [card, label] of [[{ suit: 'S', rank: 'J' }, 'Bube Pik'], [{ suit: 'H', rank: 'Q' }, 'Dame Herz'], [{ suit: 'C', rank: 'K' }, 'König Kreuz']]) assert.equal(cards.label(card), label);
});
