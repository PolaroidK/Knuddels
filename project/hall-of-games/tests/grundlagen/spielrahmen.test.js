// Stufe 1: gemeinsamer Spielrahmen – Ergebnisszene, Siegerfinale, Hinweise, Hilfe, Querformat und Viewport – genau einmal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage, createElement } = require('../hilfen/client-dom');
const { assertPageViewport } = require('../hilfen/game-viewport');

const client = path.resolve(__dirname, '../../src/client');
const run = (file, context) => vm.runInNewContext(fs.readFileSync(path.join(client, 'app', file), 'utf8'), context, { filename: file });

function boardResult() {
  const document = parsePage('<main><div id="board"></div><section id="result" data-hog-result="#board" data-hog-result-actions="#replay,#lobby" hidden><strong>Anna gewinnt.</strong></section><footer><button id="replay">Neue Partie</button><button id="lobby">Zur Lobby</button></footer></main>');
  const context = { document }; context.window = context; run('hog-board-result.js', context);
  return { document, ui: context.HogBoardResult, el: id => document.getElementById(id) };
}

test('die Ergebnisszene steht genau einmal samt Folgeaktionen auf dem Brett und erscheint erst auf Anweisung', () => {
  const f = boardResult(), result = f.el('result'), replay = f.el('replay'); let clicked = 0;
  replay.addEventListener('click', () => clicked++);
  f.ui.install(f.document); f.ui.install(f.document);
  assert.equal(f.el('result'), result); assert.equal(f.el('replay'), replay);
  assert.equal(result.hidden, true, 'Der Spielcontroller bestimmt den Zeitpunkt nach der letzten Bewegung.');
  assert.equal(f.document.querySelectorAll('.hog-board-result').length, 1);
  assert.ok(f.el('board').querySelector('.hog-board-result'));
  assert.equal(f.el('board').querySelector('.hog-board-result-panel').getAttribute('tabindex'), '0');
  assert.equal(replay.parentNode.className, 'hog-board-result-actions');
  result.hidden = false; replay.dispatch('click'); assert.equal(clicked, 1);
});

test('neue Ergebnisdaten erscheinen als sicherer Text, ersetzen Rundeninhalte ohne zweite Szene und lassen sich verbergen', () => {
  const f = boardResult(); f.ui.install(f.document);
  const replay = f.el('replay'); f.el('result').remove();
  const next = f.document.createElement('section'); next.id = 'result'; next.textContent = 'Nächste Runde';
  f.ui.create({ board: f.el('board'), content: next, actions: [replay] });
  assert.equal(f.document.querySelectorAll('.hog-board-result').length, 1);
  assert.equal(f.document.getElementById('replay'), replay); assert.equal(f.el('result').textContent, 'Nächste Runde');
  const g = boardResult(), scene = g.ui.create({ board: g.el('board') });
  scene.show({ title: '<img src=x> gewinnt', detail: '2 : 1' });
  const copy = g.el('board').querySelector('.hog-board-result-copy');
  assert.equal(copy.querySelectorAll('img').length, 0); assert.equal(copy.querySelector('h2').textContent, '<img src=x> gewinnt');
  scene.hide(); assert.equal(copy.hidden, true);
});

test('das gemeinsame Siegerfinale erscheint genau einmal, nur für den alleinigen Sieger und mit konkretem Grund', () => {
  let plays = 0, options;
  const context = { HogVictoryFireworks: { play(value) { plays += 1; options = value; } } }; context.window = context;
  run('hog-victory.js', context);
  const { HogVictory } = context;
  HogVictory.playForWinner({ id: 'm', phase: 'active', winner: 'you' });
  HogVictory.playForWinner({ id: 'lost', phase: 'finished', winner: 'opponent' });
  assert.equal(plays, 0);
  const won = { id: 'm', phase: 'finished', winner: 'you', notice: 'Die letzte Karte wurde abgelegt.' };
  HogVictory.playForWinner(won, { sound: true }); HogVictory.playForWinner(won, { sound: true });
  assert.equal(plays, 1); assert.equal(options.reason, 'Die letzte Karte wurde abgelegt.'); assert.equal(options.sound, true);
  HogVictory.playForLeader({ id: 'aufgabe', phase: 'finished', player: { id: 'me' }, ranking: [{ id: 'me', total: 0, resigned: true }, { id: 'cpu', total: 0 }] });
  assert.equal(plays, 1);
  HogVictory.playForLeader({ id: 'spitze', phase: 'finished', player: { id: 'me' }, ranking: [{ id: 'me', total: 50 }, { id: 'cpu', total: 20 }] });
  assert.equal(plays, 2);
});

test('das Finale füllt ohne Optionen den Bildschirm und ergänzt eine eigene Ergebnisszene nur um Effekte', () => {
  const body = createElement('body'), listeners = {}, drawing = { setTransform() {} };
  const context = { document: { body, createElement(tag) { const node = createElement(tag); if (tag === 'canvas') node.getContext = () => drawing; return node; } },
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener(type, fn) { listeners[type] = fn; }, removeEventListener(type) { delete listeners[type]; } };
  context.window = context; run('hog-victory-overlay.js', context);
  const full = context.HogVictoryOverlay.create('Letzte Figur im Ziel');
  assert.match(body.textContent, /GEWONNEN!Letzte Figur im Ziel/);
  assert.deepEqual(JSON.parse(JSON.stringify(full.size())), { width: 1280, height: 800 });
  full.destroy(); assert.equal(body.children.length, 0);
  const scene = createElement('section'); scene.clientWidth = 372; scene.clientHeight = 372; scene.textContent = 'Stern erobert!'; body.appendChild(scene);
  const own = context.HogVictoryOverlay.create('Keine Textkopie', { container: scene });
  assert.equal(scene.textContent, 'Stern erobert!', 'Kein zweiter Siegertext in der eigenen Szene.');
  assert.deepEqual(JSON.parse(JSON.stringify(own.size())), { width: 372, height: 372 });
  own.destroy(); assert.equal(scene.textContent, 'Stern erobert!');
});

test('eine Neustartwarnung hat während der Partie Vorrang vor normalen Hinweisen', () => {
  const context = { window: {} }; run('game-notice.js', context);
  const critical = context.window.HogGameNotice.critical;
  const warning = 'Die Hall of Games startet gleich neu; laufende Partien werden nicht erhalten bleiben.';
  for (const [state, expected] of [
    [{ phase: 'active', notice: warning }, warning], [{ phase: 'choose', notice: warning }, warning],
    [{ phase: 'finished', notice: warning }, ''], [{ phase: 'active', notice: 'Anna ist am Zug.' }, ''], [null, ''],
  ]) assert.equal(critical(state), expected, JSON.stringify(state));
});

test('die Spielhilfe zeigt die Paket-Anleitung auf Abruf als sicheren Text und erfindet keine Ersatzregel', () => {
  function page(rules) {
    const document = parsePage('<html><body><main><header><span id="version">1.0</span></header></main></body></html>');
    document.createElement = tag => { const node = createElement(tag); node.focus = () => { document.activeElement = node; }; return node; };
    const context = { document, Client: { pageData: { rules } } }; context.window = context; run('game-help.js', context);
    return document;
  }
  const document = page({ intro: 'Pakettext <img src=x>', sections: [{ title: 'Drehen und setzen', text: 'Mit „Weg setzen“ bestätigen.' }] });
  const button = document.querySelector('button');
  assert.equal(button.textContent, 'Regeln'); assert.equal(document.querySelector('[role="dialog"]'), null);
  button.onclick();
  const dialog = document.querySelector('[role="dialog"]');
  assert.match(dialog.textContent, /Pakettext <img src=x>.*Weg setzen/s); assert.equal(dialog.querySelector('img'), null);
  dialog.onkeydown({ key: 'Escape' }); assert.equal(document.querySelector('[role="dialog"]'), null); assert.equal(document.activeElement, button);
  const missing = page(undefined);
  assert.equal(missing.querySelector('button'), null); assert.equal(missing.getElementById('version').textContent, '1.0');
});

test('die Queransicht dreht nur Handys im Hochformat und Zeiger treffen in beiden Lagen denselben Weltpunkt', () => {
  const handlers = {}, properties = {}, root = { dataset: {}, classList: { add() {} }, style: { setProperty: (key, value) => { properties[key] = value; } } };
  const button = { addEventListener() {}, setAttribute() {} };
  const window = { innerWidth: 390, innerHeight: 844, addEventListener: (name, fn) => { handlers[name] = fn; }, dispatchEvent() {} };
  const context = vm.createContext({ window, Event: class { constructor(type) { this.type = type; } } });
  vm.runInContext(fs.readFileSync(path.join(client, 'app/hog-landscape-view.js'), 'utf8'), context);
  const api = window.HogLandscapeView.attach({ element: root, toggle: button }), size = { width: 1200, height: 600 };
  assert.equal(root.dataset.hogRotated, 'true');
  assert.deepEqual([properties['--hog-layout-width'], properties['--hog-layout-height']], ['844px', '390px']);
  const rotated = api.point({ getBoundingClientRect: () => ({ left: 20, top: 90, right: 320, width: 300, height: 600 }) }, { clientX: 127.5, clientY: 182.5 }, size);
  window.innerWidth = 844; window.innerHeight = 390; handlers.resize();
  assert.equal(root.dataset.hogRotated, 'false'); assert.equal(button.hidden, true);
  const normal = api.point({ getBoundingClientRect: () => ({ left: 90, top: 60, right: 750, width: 660, height: 330 }) }, { clientX: 191.75, clientY: 271.75 }, size);
  for (const point of [rotated, normal]) { assert.ok(Math.abs(point.x - 185) < 1e-9); assert.ok(Math.abs(point.y - 385) < 1e-9); }
});

test('das vergrößerbare Brett bleibt quadratisch und erreicht auf schmaler Ansicht obere wie untere Felder', () => {
  const o = { viewport: { clientWidth: 360, clientHeight: 410, scrollLeft: 0, scrollTop: 0 }, board: { style: {} }, smaller: {}, larger: {}, fit: {}, hint: {},
    point: position => position ? { x: 12, y: 12 } : { x: 12, y: 94.5 } };
  const context = { window: { addEventListener() {} } }; run('hog-board-viewport.js', context);
  const api = context.window.HogBoardViewport.create(o);
  api.refresh(); assert.deepEqual([o.board.style.width, o.board.style.height], ['360px', '360px']);
  o.larger.onclick(); o.larger.onclick();
  assert.deepEqual([o.board.style.width, o.board.style.height], ['720px', '720px']); assert.equal(o.larger.disabled, true);
  api.focus(0); assert.ok(o.viewport.scrollTop > 200); api.focus(100); assert.equal(o.viewport.scrollTop, 0);
  api.reset(); assert.equal(o.board.style.width, '360px'); assert.equal(o.smaller.disabled, true);
});

test('der mobile Spielrahmen misst die sichtbare Viewporthöhe mit Fallback und reagiert auf Drehung', () => {
  const page = path.join(client, 'games/dame/index.html');
  assertPageViewport(page, fs.readFileSync(page, 'utf8'));
});
