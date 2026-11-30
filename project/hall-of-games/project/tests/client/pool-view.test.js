const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../support/client-dom');
const root = path.resolve(__dirname, '../../src/client');

function view(width, height) {
  const document = parsePage('<html><body><main class="app-shell"><header class="topbar"><button id="lobby-close">×</button></header></main></body></html>');
  const handlers = {}, events = [], viewport = { width, height, addEventListener(type, fn) { handlers['visual-' + type] = fn; } };
  const context = { document, visualViewport: viewport, Event: class { constructor(type) { this.type = type; } },
    addEventListener(type, fn) { handlers[type] = fn; }, dispatchEvent(event) { events.push(event.type); } };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/pool/pool-view.js'), 'utf8'), context);
  return { shell: document.querySelector('main'), button: document.querySelector('.pool-view-toggle'), events,
    resize(w, h) { viewport.width = w; viewport.height = h; handlers.resize(); } };
}

test('startet am schmalen Handy direkt quer und lässt bewusst zur Hochansicht wechseln', () => {
  const f = view(390, 844);
  assert.equal(f.shell.dataset.poolRotated, 'true');
  assert.equal(f.shell.dataset.poolView, 'wide');
  assert.equal(f.shell.style['--pool-width'], '844px');
  assert.equal(f.shell.style['--pool-height'], '390px');
  assert.equal(f.button.getAttribute('aria-label'), 'Hochansicht anzeigen');
  f.button.dispatch('click');
  assert.equal(f.shell.dataset.poolRotated, 'false');
  assert.equal(f.shell.dataset.poolView, 'portrait');
  assert.equal(f.shell.style['--pool-width'], '390px');
  assert.equal(f.button.getAttribute('aria-label'), 'Queransicht anzeigen');
  assert.deepEqual(f.events, ['hog:pool-view-change']);
  f.button.dispatch('click');
  assert.equal(f.shell.dataset.poolRotated, 'true');
});

test('dreht bei echtem Querformat nicht doppelt und erhält die gewählte Hochansicht', () => {
  const f = view(390, 844); f.button.dispatch('click');
  f.resize(844, 390);
  assert.equal(f.shell.dataset.poolView, 'wide');
  assert.equal(f.shell.dataset.poolRotated, 'false');
  assert.equal(f.button.hidden, true);
  f.resize(390, 844);
  assert.equal(f.shell.dataset.poolView, 'portrait');
  assert.equal(f.button.hidden, false);
  const desktop = view(1280, 800);
  assert.equal(desktop.shell.dataset.poolRotated, 'false');
  assert.equal(desktop.shell.style['--pool-height'], '800px');
});

test('verwenden alle vier Varianten dieselbe Drehung mit Kraft und Kugelablage unter dem Tisch', () => {
  for (const variant of ['billiard', 'nine-ball', 'snooker', 'speedball']) {
    const html = fs.readFileSync(path.join(root, 'games', variant, 'index.html'), 'utf8');
    const document = parsePage(html), controls = document.querySelector('.game-controls');
    assert.ok(controls.querySelector('#pool-power-host'), variant);
    assert.ok(controls.querySelector('#pool-pocket-host'), variant);
    assert.equal(document.querySelector('.table-row').querySelector('aside'), null, variant);
    assert.equal(document.querySelector('main').getAttribute('data-game-dialog-host'), '', variant);
    assert.ok(html.indexOf('pool-pointer-space.js') < html.indexOf('pool-table.js'), variant);
    assert.match(html, /app\/pool\/pool-view\.js/);
  }
});

test('hält Tischraum bei Zugwechsel, Foultext und ausgeblendeten Zughinweisen stabil', () => {
  const css = ['pool-layout.css', 'pool-controls.css'].map(file => fs.readFileSync(path.join(root, 'styles/pool', file), 'utf8')).join('\n');
  const notice = css.match(/\.game-view \.pool-action-copy>\.match-status\{([^}]+)\}/)[1];
  assert.match(notice, /grid-column:1;grid-row:1/);
  assert.doesNotMatch(css, /flex:0 0 40px/);
  assert.match(css, /\.pool-action-copy\{[^}]*height:44px/);
  assert.match(notice, /overflow:auto/);
  assert.match(css, /\[data-phase="active"\] #pool-turn\[hidden\]\{display:block!important;visibility:hidden\}/);
  assert.match(css, /#pool-turn\{[^}]*min-width:0;[^}]*white-space:nowrap;text-overflow:ellipsis/);
  assert.match(css, /\.game-view \.game-controls\{[^}]*grid-template-rows:44px/);
  assert.match(css, /\[data-pool-view="portrait"\] \.game-controls\{[^}]*grid-template-rows:44px 38px 31px/);
});

test('bündelt Hilfe, Rückmeldung und Kugelablage einmalig im festen Aktionsplatz aller Poolvarianten', () => {
  for (const variant of ['billiard', 'nine-ball', 'snooker', 'speedball']) {
    const document = parsePage(fs.readFileSync(path.join(root, 'games', variant, 'index.html'), 'utf8'));
    const notice = document.getElementById('match-status'), tray = document.getElementById('pool-pocket-host');
    const context = { document, window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'app/pool/pool-match-view.js'), 'utf8'), context);
    const copy = document.querySelector('.pool-action-copy');
    assert.equal(notice.parentNode, copy); assert.equal(tray.parentNode, copy);
    assert.equal(document.getElementById('shot-help').parentNode, copy);
    assert.equal(document.querySelectorAll('#match-status').length, 1);
    assert.equal(copy.parentNode, document.querySelector('.game-controls'));
  }
});

test('zeigt die Stoßkraft horizontal, als Prozentwert und in zugänglichen Werten konsistent', () => {
  const document = parsePage('<html><body><aside id="host"></aside></body></html>'), context = { document }; context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/pool/pool-power-meter.js'), 'utf8'), context);
  const meter = context.HogPoolPowerMeter.create(document.getElementById('host'));
  meter.setPower(42.4);
  assert.equal(document.querySelector('.pool-power-fill').style.width, '42.4%');
  assert.equal(document.querySelector('.pool-power-value').textContent, '42 %');
  assert.equal(document.querySelector('[role="progressbar"]').getAttribute('aria-orientation'), 'horizontal');
  meter.setPower(200);
  assert.equal(document.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), '100');
  meter.setPower(-10);
  assert.equal(document.querySelector('.pool-power-fill').style.width, '0%');
});
