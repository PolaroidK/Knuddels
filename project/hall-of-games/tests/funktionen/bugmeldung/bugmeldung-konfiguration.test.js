// Empfängerkonfiguration für Bugmeldungen: nur Auslieferungswerte verlassen das Werkzeug, Schlüssel erscheinen nie in Fehlermeldungen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir } = require('../../../../tools/testing/paths.cjs');
const { loadBugReceiver } = require('../../../tools/bug-receiver-config');

const config = { workerUrl: 'https://config-test.workers.dev/', submitToken: 'config-test-'.repeat(4), pollToken: 'nicht-ausliefern' };

function write(root, file, content = JSON.stringify(config)) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
  return target;
}

test('gültige Quellen liefern nur Adresse und Sendeschlüssel; lokale Einrichtung hat Vorrang', t => {
  const expected = { url: 'https://config-test.workers.dev', token: config.submitToken };
  assert.deepEqual(loadBugReceiver('/nicht-verwendet', { CI: 'true', HOG_BUG_RECEIVER_JSON: JSON.stringify(config) }), expected);
  const root = tempDir('hall-of-games', { t, prefix: 'bug-config-' }), file = write(root, '.local/Verbindung mit Leerzeichen.json');
  assert.deepEqual(loadBugReceiver(root, { HOG_BUG_RECEIVER_CONFIG: '.local/Verbindung mit Leerzeichen.json' }), expected);
  assert.deepEqual(loadBugReceiver(root, { CI: 'true', HOG_BUG_RECEIVER_CONFIG: file }), expected);

  const sandbox = tempDir('hall-of-games', { t, prefix: 'bug-migration-' });
  const area = path.join(sandbox, 'project', 'hall-of-games');
  const profile = path.join(sandbox, 'Benutzerprofil');
  const destination = path.join(sandbox, '.local', 'hall-of-games', 'bug-receiver.json');
  write(profile, 'Desktop/Hall of Games Bug-Meldungen/Verbindung/poller-config.json');
  write(area, 'tests/hilfen/bug-receiver.json');
  assert.equal(loadBugReceiver(area, { USERPROFILE: profile }).token, config.submitToken);
  assert.ok(fs.existsSync(destination), 'Die alte Desktop-Konfiguration wird übernommen.');
  assert.ok(fs.existsSync(destination + '.example'), 'Das sichere Beispiel liegt neben der lokalen Konfiguration.');
  write(area, '.local/bug-receiver.json', JSON.stringify({ ...config, submitToken: 'lokaler-test-'.repeat(4) }));
  assert.equal(loadBugReceiver(area, { USERPROFILE: profile }).token, config.submitToken, 'Das Ziel wird nicht überschrieben.');
  fs.unlinkSync(destination);
  assert.equal(loadBugReceiver(area, { USERPROFILE: profile }).token, 'lokaler-test-'.repeat(4), 'Der Bereichsbestand hat Vorrang vor dem Desktop.');
  assert.ok(fs.existsSync(path.join(area, '.local', 'bug-receiver.json')), 'Die alte Konfiguration bleibt erhalten.');
  fs.writeFileSync(destination, '\uFEFF' + JSON.stringify(config, null, 2).replace(/\n/g, '\r\n'));
  assert.equal(loadBugReceiver(area, { USERPROFILE: profile }).token, config.submitToken, 'BOM und CRLF werden gelesen.');
  assert.throws(() => loadBugReceiver(root, { CI: 'true', USERPROFILE: profile }), /Konfiguration fehlt/, 'CI verlangt explizite Konfiguration.');
});

test('fehlende, widersprüchliche oder ungültige Konfiguration bricht ab, ohne Schlüsselwerte zu verraten', () => {
  const marker = 'geheimer-testwert-'.repeat(3);
  for (const [env, message] of [
    [{ HOG_BUG_RECEIVER_JSON: '' }, /leer/], [{ HOG_BUG_RECEIVER_CONFIG: ' ' }, /leer/],
    [{ HOG_BUG_RECEIVER_JSON: '{}', HOG_BUG_RECEIVER_CONFIG: 'datei.json' }, /nicht beide/],
    [{ HOG_BUG_RECEIVER_CONFIG: 'fehlt.json' }, /kann nicht gelesen/],
  ]) assert.throws(() => loadBugReceiver('.', env), message);
  for (const text of [marker, '{"submitToken":"' + marker + '"', 'null', '[]',
    JSON.stringify({ workerUrl: 'http://unsicher.workers.dev', submitToken: marker }),
    JSON.stringify({ workerUrl: config.workerUrl, submitToken: 'kurz' }),
    JSON.stringify({ workerUrl: config.workerUrl, submitToken: 123 })]) {
    assert.throws(() => loadBugReceiver('.', { HOG_BUG_RECEIVER_JSON: text }), error => !error.message.includes(marker) && /gültig|ungültig/.test(error.message));
  }
});
