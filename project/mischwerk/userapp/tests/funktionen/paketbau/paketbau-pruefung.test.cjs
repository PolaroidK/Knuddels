// Uploadprüfung: Buildnummern, veränderte und zusätzliche Dateien werden vor einer Freigabe erkannt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { checkUpload } = require('../../../tools/checks/upload.cjs');
const { fixture } = require('../../hilfen/paketbau.fixture.cjs');
test('Uploadprüfung weist fehlende, ungültige und fremde Buildnummern zurück', t => {
  const f = fixture(t), file = path.join(f.project, 'package.json');
  const release = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const buildNumber of [undefined, 0, -1, 1.5, String(release.buildNumber)]) {
    fs.writeFileSync(file, JSON.stringify({ ...release, buildNumber }));
    assert.throws(() => checkUpload({project:f.project}), /Buildnummer/);
  }
  fs.writeFileSync(file, JSON.stringify(release));
  const manifestFile = path.join(f.project, 'deployment/manifests/manifest-live.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  manifest.buildNumber += 1; fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  assert.throws(() => checkUpload({project:f.project}), /Upload-Buildnummer/);
});
test('Uploadprüfung weist veränderte Upload- und Quelldateien unabhängig zurück', t => {
  const f = fixture(t), rel = 'www/js/radio/markup.js';
  const upload = path.join(f.upload, 'MischWerk', rel), source = path.join(f.project, 'app', rel);
  const original = fs.readFileSync(upload);
  fs.appendFileSync(upload, '\n');
  assert.throws(() => checkUpload({project:f.project}), /markup.js/);
  fs.writeFileSync(upload, original); fs.appendFileSync(source, '\n');
  assert.throws(() => checkUpload({project:f.project}), /Upload weicht von den Quellen ab/);
});
test('Uploadprüfung weist zusätzliche Dateien im Upload und Appordner zurück', t => {
  const f = fixture(t), extra = path.join(f.upload, 'fremd.txt');
  fs.writeFileSync(extra, 'fremd');
  assert.throws(() => checkUpload({project:f.project}), /Fremde Dateien neben der App/);
  fs.unlinkSync(extra); fs.writeFileSync(path.join(f.upload, 'MischWerk/fremd.txt'), 'fremd');
  assert.throws(() => checkUpload({project:f.project}), /Unerwartete oder fehlende Laufzeitdateien/);
});
