const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

test('der vorhandene Siegklang stoppt beim Ausschalten und ignoriert veraltete Startdaten', () => {
  let receive, opened = 0, closed = 0;
  const value = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  function AudioContext() { opened++; this.currentTime = 0; this.destination = {}; this.close = () => { closed++; return Promise.resolve(); }; this.createOscillator = () => ({ frequency: value, connect() {}, start() {}, stop() {} }); this.createGain = () => ({ gain: value, connect() {} }); }
  const context = { AudioContext, HogClientTransport: { listen(type, fn) { assert.equal(type, 'hog:sound:settings'); receive = fn; } } }; context.window = context;
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/app/hog-victory-sound.js'), 'utf8'), context);
  const first = context.HogVictorySound.play({ sound: true }); assert.equal(opened, 1);
  receive({ enabled: false }); assert.equal(closed, 1); first.close(); assert.equal(closed, 1);
  assert.equal(context.HogVictorySound.play({ sound: true }), null); assert.equal(opened, 1);
  receive({ enabled: true }); const second = context.HogVictorySound.play({ sound: false }); assert.equal(opened, 2); second.close(); assert.equal(closed, 2);
});
