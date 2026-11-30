const { recycleBuild } = require('../../tools/recycleBuild');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const temporary = path.join(require('../../tools/areaPaths').BUILD_ROOT, 'test-temp');
fs.mkdirSync(temporary, { recursive: true });
const { loadBugReceiver } = require('../../tools/bugReceiverConfig');

const config = { workerUrl: 'https://config-test.workers.dev/', submitToken: 'config-test-'.repeat(4), pollToken: 'nicht-ausliefern' };

function fixture(t) {
  const root = fs.mkdtempSync(path.join(temporary, 'hog-config-test-'));
  t.after(() => recycleBuild(root));
  return root;
}

function write(root, file, content = JSON.stringify(config)) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
  return target;
}

test('liest CI-JSON ohne Benutzerprofil und gibt ausschließlich Auslieferungswerte zurück', () => {
  assert.deepEqual(loadBugReceiver('/nicht-verwendet', { CI: 'true', HOG_BUG_RECEIVER_JSON: JSON.stringify(config) }), {
    url: 'https://config-test.workers.dev', token: config.submitToken
  });
});

test('löst explizite relative Pfade am Repository auf und unterstützt absolute Pfade mit Leerzeichen', (t) => {
  const root = fixture(t);
  const file = write(root, '.local/Verbindung mit Leerzeichen.json');
  const relative = loadBugReceiver(root, { HOG_BUG_RECEIVER_CONFIG: '.local/Verbindung mit Leerzeichen.json' });
  assert.deepEqual(loadBugReceiver(root, { CI: 'true', HOG_BUG_RECEIVER_CONFIG: file }), relative);
});

test('liest UTF-8-Konfigurationsdateien mit Windows-BOM und CRLF', (t) => {
  const root = fixture(t);
  write(root, '.local/bug-receiver.json', '\uFEFF' + JSON.stringify(config, null, 2).replace(/\n/g, '\r\n'));
  assert.equal(loadBugReceiver(root, {}).token, config.submitToken);
});

test('erhält lokale und historische Einrichtung; CI verlangt explizite Konfiguration', (t) => {
  const root = fixture(t);
  const profile = path.join(root, 'Benutzerprofil');
  write(profile, 'Desktop/Hall of Games Bug-Meldungen/Verbindung/poller-config.json');
  assert.equal(loadBugReceiver(root, { USERPROFILE: profile }).token, config.submitToken);
  write(root, '.local/bug-receiver.json', JSON.stringify({ ...config, submitToken: 'lokaler-test-'.repeat(4) }));
  assert.equal(loadBugReceiver(root, { USERPROFILE: profile }).token, 'lokaler-test-'.repeat(4));
  assert.throws(() => loadBugReceiver(root, { CI: 'true', USERPROFILE: profile }), /Konfiguration fehlt/);
  assert.throws(() => loadBugReceiver(root, { HOG_BUG_RECEIVER_CONFIG: 'fehlt.json', USERPROFILE: profile }), /kann nicht gelesen/);
});

test('verwirft leere und widersprüchliche explizite Einstellungen ohne lokalen Ersatz', () => {
  for (const env of [
    { HOG_BUG_RECEIVER_JSON: '' }, { HOG_BUG_RECEIVER_CONFIG: ' ' },
    { HOG_BUG_RECEIVER_JSON: '{}', HOG_BUG_RECEIVER_CONFIG: 'datei.json' }
  ]) { assert.throws(() => loadBugReceiver('.', env), /leer|nicht beide/); }
});

test('meldet ungültige Inhalte ohne Parserausschnitte oder Schlüsselwerte', () => {
  const marker = 'geheimer-testwert-'.repeat(3);
  for (const text of [marker, '{"submitToken":"' + marker + '"', 'null', '[]',
    JSON.stringify({ workerUrl: 'http://unsicher.workers.dev', submitToken: marker }),
    JSON.stringify({ workerUrl: config.workerUrl, submitToken: 'kurz' }),
    JSON.stringify({ workerUrl: config.workerUrl, submitToken: 123 })]) {
    assert.throws(() => loadBugReceiver('.', { HOG_BUG_RECEIVER_JSON: text }), (error) => {
      assert.ok(!error.message.includes(marker));
      return /gültig|ungültig/.test(error.message);
    });
  }
});
