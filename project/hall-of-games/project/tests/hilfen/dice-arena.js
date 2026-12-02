const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createElement } = require('./client-dom');

function arenaFixture(options = {}) {
  let now = 0, serial = 0;
  const timers = new Map(), frames = new Map(), listeners = {}, documentListeners = {};
  const box = { left: 10, top: 20, width: 360, height: 240, ...options.box };
  function element(tag) {
    const node = createElement(tag);
    node.removeAttribute = name => { delete node.attributes[name]; };
    node.removeChild = child => child.remove();
    node.getBoundingClientRect = () => ({ left: 40, top: 300, width: 70, height: 70 });
    return node;
  }
  const body = element('body');
  const document = { body, hidden: false, visibilityState: 'visible', createElement: element,
    addEventListener(name, fn) { (documentListeners[name] ||= new Set()).add(fn); },
    removeEventListener(name, fn) { documentListeners[name]?.delete(fn); } };
  const window = { document, console, Promise, HogClientRandom: { next: () => .47 },
    matchMedia: () => ({ matches: !!options.reduced }),
    addEventListener(name, fn) { (listeners[name] ||= new Set()).add(fn); },
    removeEventListener(name, fn) { listeners[name]?.delete(fn); },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(fn, delay) { timers.set(++serial, { fn, at: now + delay }); return serial; },
    clearTimeout(id) { timers.delete(id); } };
  const context = { window, document, Math, Promise, console, Image: function () {},
    requestAnimationFrame: window.requestAnimationFrame, cancelAnimationFrame: window.cancelAnimationFrame,
    setTimeout: window.setTimeout, clearTimeout: window.clearTimeout };
  let files = ['hog-dice3d-math.js', 'hog-dice3d-assets.js', 'hog-dice3d-scene.js', 'hog-dice3d.js',
    'hog-dice-throw-physics.js', 'hog-dice-arena-assets.js', 'hog-dice-arena-layout.js',
    'hog-dice-arena-orientation.js', 'hog-dice-arena-motion.js', 'hog-dice-arena-tray.js', 'hog-runtime-activity.js', 'hog-dice-arena-animation.js', 'hog-dice-arena.js'];
  if (options.game) {
    const html = fs.readFileSync(path.resolve(__dirname, '../../src/client/games', options.game, 'index.html'), 'utf8');
    files = [...html.matchAll(/src="\.\.\/\.\.\/app\/([^"?]+)(?:\?[^"]*)?"/g)].map(match => match[1]).filter(file => files.includes(file));
  }
  for (const file of files) vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app', file), 'utf8'), context, { filename: file });
  function tick(ms = 16) {
    now += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); }
    const batch = [...frames]; frames.clear(); batch.forEach(([, fn]) => fn(now));
  }
  function advance(ms) { for (let elapsed = 0; elapsed < ms; elapsed += 10) tick(Math.min(10, ms - elapsed)); }
  const board = element('div'); board.getBoundingClientRect = () => ({ ...box });
  return { window, document, box, board, element, tick, advance, frames, timers,
    dispatch(name) { [...(listeners[name] || [])].forEach(fn => fn()); },
    hidden(value) { document.hidden = value; document.visibilityState = value ? 'hidden' : 'visible'; [...(documentListeners.visibilitychange || [])].forEach(fn => fn()); } };
}
module.exports = { arenaFixture };
