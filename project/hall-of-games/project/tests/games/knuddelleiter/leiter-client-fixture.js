const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { setup } = require('./leiter-fixture'), { parsePage } = require('../../support/client-dom');
const root = path.resolve(__dirname, '../../../src/client'), gamePath = 'games/knuddelleiter/';
function fixture(count = 2, withSound = false) {
  const backend = setup(count), game = backend.match.start(backend.players).game;
  const document = parsePage(fs.readFileSync(path.join(root, gamePath, 'index.html'), 'utf8')); let receive, onError, now = 0, serial = 0, clears = 0, activeDice;
  const frames = new Map(), timers = new Map(), rolls = [], sent = [], finales = [];
  document.hidden = false; document.visibilityState = 'visible'; document.getElementById('board').clientWidth = 700;
  const resign = document.getElementById('resign'); resign.insertAdjacentElement = (where, node) => { const parent = resign.parentNode; parent.insertBefore(node, parent.children[parent.children.indexOf(resign) + 1]); };
  const context = { document, Date: { now: () => now }, Client: { pageData: { sound: true, guide: backend.context.HOG.core.gameGuides.knuddelleiter } },
    HogLeiterTransport: { onState(fn) { receive = fn; }, onError(fn) { onError = fn; }, connect() {}, roll() { sent.push('roll'); return true; }, resign() { sent.push('resign'); return true; }, replay() { sent.push('replay'); return true; } },
    HogDiceArena: { show() {}, roll(opts) { rolls.push(opts); activeDice = opts.onDone; }, clear() { clears++; const done = activeDice; activeDice = null; if (done) done(); } },
    HogVictoryFireworks: { play(opts) { finales.push(opts); } },
    requestAnimationFrame(work) { frames.set(++serial, work); return serial; }, cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(work, delay) { timers.set(++serial, { work, delay, at: now + delay }); return serial; }, clearTimeout(id) { timers.delete(id); }, setInterval() {}, addEventListener() {} };
  context.window = context;
  const sounds = withSound ? require('../../support/defeat-sound').attach(context, 'knuddelleiter', withSound) : [];
  const files = ['app/hog-runtime-activity.js', 'app/hog-event-playback.js', 'app/hog-board-viewport.js', 'app/hog-resign-confirmation.js', 'app/hog-victory.js',
    ...['geometry', 'board', 'animation', 'event-state', 'game'].map(name => gamePath + 'app/knuddelleiter-' + name + '.js')];
  for (const file of files) if (fs.existsSync(path.join(root, file))) vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  function tick(ms = 50) { now += ms; const work = [...frames.values()]; frames.clear(); work.forEach(fn => fn(now)); for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.work(); } }
  function flush() { let guard = 0; while (frames.size || [...timers.values()].some(timer => timer.delay !== 250) || activeDice) { if (activeDice) { const done = activeDice; activeDice = null; done(); } tick(); assert.ok(++guard < 20000); } }
  return { sounds, ...backend, game, context, document, frames, rolls, sent, finales, send: (state = backend.match.snapshot(game, backend.players[0].id)) => receive(state), tick, flush, error: message => onError({ message }), clears: () => clears };
}
module.exports = { fixture };
