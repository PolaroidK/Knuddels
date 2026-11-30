const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { parsePage } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client/games/knuddelgans');
function fixture() {
  const document = parsePage(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), events = {};
  const viewport = document.getElementById('board-viewport'); viewport.clientWidth = 390; viewport.clientHeight = 500; viewport.scrollLeft = 0; viewport.scrollTop = 0;
  const context = { document, Math, window: { addEventListener(name, work) { events[name] = work; } } };
  for (const file of ['knuddelgans-field-coordinates.js', 'knuddelgans-motion.js']) vm.runInNewContext(fs.readFileSync(path.join(root, 'app', file), 'utf8'), context);
  context.HogGansMotion = context.window.HogGansMotion;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/knuddelgans-board.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(root, '../../app/hog-board-viewport.js'), 'utf8'), context);
  context.HogBoardViewport = context.window.HogBoardViewport;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/knuddelgans-animation.js'), 'utf8'), context);
  context.HogGansAnimation = context.window.HogGansAnimation;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'app/knuddelgans-viewport.js'), 'utf8'), context);
  const board = document.getElementById('board'); return { document, viewport, board, context, events };
}

test('vergrößert das unveränderte quadratische Brett und macht ein Sonderfeld gezielt erreichbar', () => {
  const f = fixture(), api = f.context.window.HogGansViewport; api.refresh();
  const initial = parseFloat(f.board.style.width); f.document.getElementById('zoom-in').onclick(); f.document.getElementById('zoom-in').onclick();
  assert.equal(f.board.style.width, f.board.style.height); assert.ok(parseFloat(f.board.style.width) > initial); assert.equal(f.document.getElementById('zoom-in').disabled, true);
  api.focus(31); const point = f.context.HogGansMotion.point(31), size = parseFloat(f.board.style.width);
  assert.ok(size * point.x / 100 >= f.viewport.scrollLeft && size * point.x / 100 <= f.viewport.scrollLeft + f.viewport.clientWidth);
  assert.ok(size * point.y / 100 >= f.viewport.scrollTop && size * point.y / 100 <= f.viewport.scrollTop + f.viewport.clientHeight);
  const panel = f.context.window.HogGansBoard.panel(f.board, { type: 'well' });
  assert.equal(panel.parentNode, f.document.getElementById('board-scene'), 'Feldmeldung bleibt außerhalb des vergrößerten und verschobenen Bildes erreichbar');
  f.document.getElementById('zoom-fit').onclick(); assert.equal(parseFloat(f.board.style.width), initial); assert.equal(f.viewport.scrollLeft, 0); assert.equal(f.viewport.scrollTop, 0);
});

test('behält bei geringer Querformathöhe bedienbare Geometrie und eine eindeutige Resetaktion', () => {
  const f = fixture(); f.viewport.clientHeight = 100; f.events.resize();
  assert.equal(f.board.style.width, f.board.style.height); assert.ok(parseFloat(f.board.style.height) > f.viewport.clientHeight);
  assert.equal(f.document.getElementById('board-hint').hidden, true);
  assert.equal(f.document.getElementById('zoom-fit').textContent, 'Ganzes Brett');
});
