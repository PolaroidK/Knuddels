// Bestätigte Darstellungsverträge der Poolvarianten: Queransicht, Zielkoordinaten, Kugelmaßstab, Zielhilfe und Foulmeldung.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parsePage } = require('../../hilfen/client-dom');

const client = path.resolve(__dirname, '../../../src/client/app/pool');
const run = (file, context) => { vm.runInNewContext(fs.readFileSync(path.join(client, file), 'utf8'), context, { filename: file }); return context; };

function view(width, height) {
  const document = parsePage('<html><body><main class="app-shell"><header class="topbar"><button id="lobby-close">×</button></header></main></body></html>');
  const handlers = {}, viewport = { width, height, addEventListener() {} };
  const context = { document, visualViewport: viewport, Event: class { constructor(type) { this.type = type; } }, addEventListener(type, fn) { handlers[type] = fn; }, dispatchEvent() {} };
  context.window = context; run('pool-view.js', context);
  return { shell: document.querySelector('main'), button: document.querySelector('.pool-view-toggle'), resize(w, h) { viewport.width = w; viewport.height = h; handlers.resize(); } };
}

test('startet am schmalen Handy quer, erlaubt die Hochansicht und dreht echtes Querformat nicht doppelt', () => {
  const phone = view(390, 844);
  assert.deepEqual([phone.shell.dataset.poolRotated, phone.shell.dataset.poolView, phone.shell.style['--pool-width']], ['true', 'wide', '844px']);
  phone.button.dispatch('click');
  assert.deepEqual([phone.shell.dataset.poolRotated, phone.shell.dataset.poolView, phone.button.getAttribute('aria-label')], ['false', 'portrait', 'Queransicht anzeigen']);
  phone.resize(844, 390);
  assert.deepEqual([phone.shell.dataset.poolView, phone.shell.dataset.poolRotated, phone.button.hidden], ['wide', 'false', true]);
  assert.equal(view(1280, 800).shell.dataset.poolRotated, 'false');
});

test('übernimmt Zielkoordinaten auch in gedrehter, skalierter und 3D-transformierter Ansicht', () => {
  const context = { getComputedStyle: node => ({ transform: node.transform }) }; context.window = context;
  run('pool-pointer-space.js', context);
  const geometry = { image: { width: 1000, height: 600, felt: [100, 50, 900, 550], scale: 2 } };
  for (const [transform, ancestor, rect, event] of [
    ['none', null, { left: 10, top: 20, width: 500, height: 300 }, { clientX: 210, clientY: 120 }],
    ['matrix(0,1,-1,0,0,0)', null, { left: 100, top: 50, width: 300, height: 500 }, { clientX: 300, clientY: 250 }],
    ['none', 'matrix(0,1,-1,0,-422,-195)', { left: 100, top: 50, width: 300, height: 500 }, { clientX: 300, clientY: 250 }],
    ['matrix(0,1,-1,0,0,0)', 'matrix(2,0,0,2,0,0)', { left: 500, top: 200, width: 600, height: 1000 }, { clientX: 900, clientY: 600 }],
    ['none', 'matrix3d(0,1,0,0,-1,0,0,0,0,0,1,0,0,0,0,1)', { left: 100, top: 50, width: 300, height: 500 }, { clientX: 300, clientY: 250 }],
  ]) {
    const root = { clientWidth: 500, clientHeight: 300, transform, parentElement: ancestor ? { transform: ancestor, parentElement: null } : null, getBoundingClientRect: () => rect };
    const point = context.HogPoolPointerSpace.point(root, event, geometry);
    assert.ok(Math.abs(point.x - 600) < 1e-8 && Math.abs(point.y - 700) < 1e-8, `${transform} / ${ancestor}: ${point.x}, ${point.y}`);
  }
});

test('skaliert Kugelbilder proportional zum Kollisionsradius und zeigt Erstkontakt und Auslauf der Zielhilfe', () => {
  const document = parsePage('<div id="table"></div>'), balls = run('pool-ball-renderer.js', { document, window: { HogPoolBallAssetPath: () => '/ball.png' } });
  const geometry = { radius: .03286125, image: { scale: .0025, width: 1199 } }, renderer = balls.window.HogPoolBallRenderer.create(document.getElementById('table'), geometry, () => {});
  for (const [id, measured] of [['cue', 249], [15, 242], ['red-1', 251]]) {
    const ball = { id }; renderer.add(ball);
    const visible = parseFloat(ball.node.style.getPropertyValue('--pool-ball-size')) / 100 * geometry.image.width * measured / 288;
    assert.ok(Math.abs(visible * geometry.image.scale - geometry.radius * 2) < 1e-9, String(id));
    assert.equal(ball.node.style.height, undefined, 'Beide Bildachsen skalieren gemeinsam');
  }
  const trace = run('pool-aim-geometry.js', { window: {} }).window.HogPoolAimGeometry.trace, table = { radius: .03, width: 2.5, height: 1.25 }, cue = { id: 'cue', x: .4, y: .6 };
  const near = { id: 1, x: 1, y: .6 }, straight = trace(cue, { x: 2, y: .6 }, [cue, { id: 2, x: 1.5, y: .6 }, { id: 3, x: .7, y: .6, out: true }, near], table);
  assert.equal(straight.target, near); assert.ok(Math.abs(straight.contact.x - .94) < 1e-9); assert.equal(straight.cueEnd, undefined);
  const cut = { id: 'red-1', x: 1, y: .63 }, angled = trace(cue, { x: 2, y: .6 }, [cue, cut], table);
  const nx = angled.objectEnd.x - cut.x, ny = angled.objectEnd.y - cut.y, tx = angled.cueEnd.x - angled.contact.x, ty = angled.cueEnd.y - angled.contact.y;
  assert.ok(Math.abs(nx * tx + ny * ty) < 1e-9 && ny > 0 && ty < 0, 'Auslauf der Weißen rechtwinklig zur Kollisionsnormalen');
  assert.ok(Math.abs(trace(cue, { x: .4, y: 2 }, [cue], table).contact.y - 1.22) < 1e-9, 'Freie Ziellinie endet an der Bande');
});

test('meldet ein Foul nach dem Ausrollen genau einmal und startet Zugzeit oder Computer erst danach', () => {
  let timer, now = 1000, flashes = 0;
  const applied = [], scene = { effects: { classList: { add() {}, remove() {} } }, show: () => flashes++, hide() {} };
  const feedback = run('pool-feedback.js', { Date: { now: () => now }, window: { setTimeout: fn => { timer = fn; return 1; }, clearTimeout: () => { timer = null; } } });
  const controller = feedback.window.HogPoolFeedback.create(scene, { changed() {}, apply: state => applied.push(state), released() {} });
  const foul = { turn: 'opponent', notice: 'Foul – Weiße versenkt.', feedback: { id: 'shot-1', message: 'Foul – Weiße versenkt.', milliseconds: 1800 } };
  controller.offer(foul); controller.offer(foul); controller.offer({ turn: 'opponent', turnDeadline: 23000, notice: '' });
  assert.equal(flashes, 1); assert.equal(applied.length, 0);
  now += 1800; timer();
  assert.equal(applied[0].turnDeadline, 23000); assert.equal(controller.offer(foul), false);

  for (const computer of [false, true]) {
    const timers = new Map(), published = []; let serial = 0, planning = 0;
    const game = { id: 'test', phase: 'active', pendingShotId: 'shot-1', turn: '2', timeoutEnabled: true };
    const context = { HOG: { ui: {}, game: { createPoolPlanningQueue: () => ({ enqueue: () => planning++ }) } }, Date,
      setTimeout: (fn, ms) => { timers.set(++serial, { fn, ms }); return serial; }, clearTimeout: id => timers.delete(id) };
    vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../src/backend/shared/pool/ui/HogPoolTurnFlow.js'), 'utf8'), context);
    const flow = context.HOG.ui.createPoolTurnFlow({ finishShot: () => ({ game, notice: 'Foul – Weiße versenkt.' }), isComputerTurn: () => computer },
      { turnTimers: {}, publish: state => published.push({ feedback: state.feedback, deadline: state.turnDeadline }) });
    flow.finish(game, '1', false, {});
    assert.equal(published[0].feedback.id, 'shot-1'); assert.equal(published[0].deadline, 0); assert.equal(planning, 0);
    const [id, pending] = [...timers.entries()].find(([, job]) => job.ms === 1800); timers.delete(id); pending.fn();
    assert.equal(game.feedback, null);
    if (computer) assert.equal(planning, 1); else assert.ok(game.turnDeadline >= Date.now() + 19900);
  }
});
