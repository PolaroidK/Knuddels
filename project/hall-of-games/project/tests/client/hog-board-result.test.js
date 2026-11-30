const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../support/client-dom');
const client = path.resolve(__dirname, '../../src/client');
const source = fs.readFileSync(path.join(client, 'app/hog-board-result.js'), 'utf8');
function fixture() {
  const document = parsePage('<main><div id="board"></div><section id="result" data-hog-result="#board" data-hog-result-actions="#replay,#lobby" hidden><strong>Anna gewinnt.</strong></section><footer><button id="replay">Neue Partie</button><button id="lobby">Zur Lobby</button></footer></main>');
  const context = { document }; context.window = context; vm.runInNewContext(source, context);
  return { document, ui: context.HogBoardResult, el: id => document.getElementById(id) };
}
test('verschiebt die bestehende Ergebnisszene samt Aktionen einmalig auf das Brett', () => {
  const f = fixture(), result = f.el('result'), replay = f.el('replay'); let clicked = 0;
  replay.addEventListener('click', () => clicked++);
  f.ui.install(f.document); f.ui.install(f.document);
  assert.equal(f.el('result'), result); assert.equal(f.el('replay'), replay);
  assert.equal(result.hidden, true, 'Der Spielcontroller bestimmt weiterhin den richtigen Zeitpunkt.');
  assert.equal(f.document.querySelectorAll('.hog-board-result').length, 1);
  assert.ok(f.el('board').querySelector('.hog-board-result'));
  assert.equal(f.el('board').querySelector('.hog-board-result-panel').getAttribute('tabindex'), '0', 'Auch Ergebnisse ohne Folgeknopf bleiben per Tastatur scrollbar.');
  assert.equal(replay.parentNode.className, 'hog-board-result-actions');
  result.hidden = false; assert.equal(f.el('board').querySelectorAll('strong').filter(node => node.textContent === 'Anna gewinnt.').length, 1);
  replay.dispatch('click'); assert.equal(clicked, 1);
});
test('ersetzt dynamische Rundeninhalte ohne zweite Szene oder verlorene Aktionsknöpfe', () => {
  const f = fixture(); f.ui.install(f.document);
  const replay = f.el('replay'); f.el('result').remove();
  const next = f.document.createElement('section'); next.id = 'result'; next.textContent = 'Nächste Runde';
  f.ui.create({ board: f.el('board'), content: next, actions: [replay] });
  assert.equal(f.document.querySelectorAll('.hog-board-result').length, 1);
  assert.equal(f.document.querySelectorAll('#result').length, 1);
  assert.equal(f.document.getElementById('replay'), replay);
  assert.equal(f.el('result').textContent, 'Nächste Runde');
});
test('stellt neue Ergebnisdaten als sicheren Text dar und lässt sich für die nächste Partie verbergen', () => {
  const f = fixture(), scene = f.ui.create({ board: f.el('board') });
  scene.show({ title: '<img src=x> gewinnt', detail: '2 : 1' });
  const copy = f.el('board').querySelector('.hog-board-result-copy');
  assert.equal(copy.hidden, false); assert.equal(copy.querySelectorAll('img').length, 0);
  assert.equal(copy.querySelector('h2').textContent, '<img src=x> gewinnt');
  assert.equal(copy.querySelector('p').textContent, '2 : 1');
  scene.hide(); assert.equal(copy.hidden, true);
});
test('alle Spiele laden denselben Ergebnisvertrag vor ihren Spielcontrollern', () => {
  const games = path.join(client, 'games'); let count = 0, declared = 0;
  for (const game of fs.readdirSync(games)) {
    const file = path.join(games, game, 'index.html'); if (!fs.existsSync(file)) continue;
    const html = fs.readFileSync(file, 'utf8'); count++;
    assert.match(html, /\.\.\/\.\.\/styles\/hog-board-result\.css/, game);
    assert.ok(html.indexOf('../../app/hog-board-result.js') > 0, game);
    const document = parsePage(html);
    for (const content of document.querySelectorAll('[data-hog-result]')) {
      declared++; assert.ok(document.querySelector(content.getAttribute('data-hog-result')), game + ': echte Spielfläche');
      for (const selector of content.getAttribute('data-hog-result-actions').split(',')) assert.ok(document.querySelector(selector), game + ': vorhandene Folgeaktion');
    }
  }
  assert.equal(count, 32); assert.equal(declared, 20);
  assert.match(fs.readFileSync(path.join(client, 'games/knuddelcode/app/knuddelcode-game.js'), 'utf8'), /HogBoardResult\.create\(\{ board:document\.getElementById\('code-board-stage'\)/, 'Knuddelcode bindet die Szene an das Brett und zeigt sie nach der Animation.');
  const manifest = require('../../config/game-packages');
  assert.ok(manifest.shared.clientDependencies.includes('app/hog-board-result.js'));
  assert.ok(manifest.shared.clientDependencies.includes('styles/hog-board-result.css'));
});
