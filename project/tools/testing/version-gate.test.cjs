const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { REPOSITORY_ROOT, tempDir } = require('./paths.cjs');
const { checkVersionGate } = require('./version-gate.cjs');
const { writeVersionGateApp, adapter } = require('./version-gate.fixture.cjs');

// Benötigt die installierte gemeinsame Emulator-Laufzeit (npm ci --ignore-scripts --prefix project/emulator/project/Emulator).
const emulatorRoot = path.join(REPOSITORY_ROOT, 'project', 'emulator', 'project', 'Emulator');

function probeArea(t, options) {
  const root = tempDir('tools', { t, prefix: 'versionstor-' });
  fs.mkdirSync(path.join(root, 'project', 'probe'), { recursive: true });
  const dist = path.join(root, 'build', 'probe', 'dist');
  writeVersionGateApp(dist, options);
  return { ...adapter, area: 'probe', root, dist, emulatorRoot };
}

test('Versionstor-Vertrag besteht mit korrektem Tor am echten AppRunner und räumt seine Kopie auf', t => {
  const options = probeArea(t);
  checkVersionGate(options);
  assert.deepEqual(fs.readdirSync(path.join(options.root, 'build', 'probe', 'test-temp')), []);
});

test('Versionstor-Vertrag erkennt ein Tor, das gleiche Versionen durchlässt', t => {
  assert.throws(() => checkVersionGate(probeArea(t, { ignoreVersion: true })), /Gleiche Version mit höherem Build/);
});

test('Versionstor-Vertrag verlangt einen vollständigen Adapter und einen gebauten Stand', t => {
  assert.throws(() => checkVersionGate({ area: 'probe' }), /Adapter unvollständig: appName/);
  const options = probeArea(t);
  assert.throws(() => checkVersionGate({ ...options, dist: path.join(options.root, 'fehlt') }), /Gebauter Stand fehlt/);
});
