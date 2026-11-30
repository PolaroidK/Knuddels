'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const M = {}, listeners = {};
let resizeCallback;
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../src/client/components/room-cat-placement.js'), 'utf8'), {
  window: { MichaseckeClient: M, addEventListener: (name, callback) => { listeners[name] = callback; },
    ResizeObserver: function(callback) { resizeCallback = callback; this.observe = () => {}; this.disconnect = () => {}; } }
});
const calculate = M.catPlacement.calculate;
assert.strictEqual(calculate(0, 298, 'sleepy'), null);
for (const mood of ['sleepy', 'curious', 'delighted', 'mischievous']) {
  for (const width of [320, 390, 550, 680, 844, 1024, 1440]) {
    const layout = calculate(width, 298, mood);
    assert(layout.left >= 0 && layout.left + layout.width <= width + .001, mood + ' muss im Bild bleiben.');
    assert(layout.pan >= 0 && layout.pan <= 1);
    const scale = Math.max(width / 1024, 298 / 372);
    const reference = calculate(1024, 372, mood);
    assert(Math.abs(layout.width - reference.width * scale) < .001, 'Die Katze skaliert gemeinsam mit den Möbeln.');
    const feet = 298 - layout.bottom - layout.width * 3 / 4 * (1 - 183 / 192);
    const referenceFeet = 372 - reference.bottom - reference.width * 3 / 4 * (1 - 183 / 192);
    const expected = (298 - 372 * scale) * .56 + referenceFeet * scale;
    assert(Math.abs(feet - expected) < .001, 'Die Pfoten müssen auf derselben Bildfläche bleiben.');
  }
}
const backdrop = { style: {} }, values = {};
const scene = { clientWidth: 1024, clientHeight: 372, querySelector: () => backdrop };
M.catPlacement.update(scene, { style: { setProperty(key, value) { values[key] = value; } } }, 'delighted');
assert.strictEqual(values['--cat-left'], '227px');
scene.clientWidth = 320; scene.clientHeight = 298;
resizeCallback();
assert(Number.parseFloat(values['--cat-left']) >= 0);
assert.notStrictEqual(backdrop.style.objectPosition, '50% 56%', 'Der Fenstersitz braucht schmal einen anderen Bildausschnitt.');
assert.strictEqual(typeof listeners.resize, 'function', 'Ältere Browser erhalten eine Größenänderungsbehandlung.');
