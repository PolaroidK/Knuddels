const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..', '..', '..');
const poller = fs.readFileSync(path.join(root, 'project', 'tools', 'hog-bug-poller.js'), 'utf8');
const launcher = fs.readFileSync(path.join(root, 'project', 'tools', 'hog-bug-poller.vbs'), 'utf8');

test('Desktop-Bugempfänger benachrichtigt nach bestätigter Speicherung und bleibt unsichtbar', function () {
  assert.match(poller, /function notify\(reports\)/);
  assert.match(poller, /ToastNotificationManager/);
  assert.match(poller, /windowsHide: true/);
  assert.match(poller, /log\(reports\.length \+ ' Bugmeldung\(en\) gespeichert\.'\);\s+notify\(reports\);/);
  assert.match(launcher, /shell\.Run command, 0, False/);
});

test('Desktop-Bugempfänger schont das tägliche Cloudflare-KV-Lesekontingent', function () {
  assert.match(poller, /const interval = 1800000;/);
});

test('Desktop-Bugempfänger legt Bildanhänge neben der JSON-Meldung ab', function () {
  assert.match(poller, /function imageExtension\(type\)/);
  assert.match(poller, /'image\/jpeg': 'jpg'/);
  assert.match(poller, /Buffer\.from\(image\.data, 'base64'\)/);
  assert.match(poller, /base \+ '\.' \+ extension/);
});
