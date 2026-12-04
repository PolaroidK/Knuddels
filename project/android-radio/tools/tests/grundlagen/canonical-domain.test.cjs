const TOOLS = require('node:path').resolve(__dirname, '../..');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(TOOLS, '../firebase/hosting/preview/canonical-domain.js'), 'utf8');

function redirect(href) {
  const location = new URL(href);
  const calls = [];
  location.replace = destination => calls.push(destination);
  vm.runInNewContext(script, { location, URL });
  return calls;
}

test('Alte Homepage wechselt mit Pfad, Suchparametern und Seitenreiter zur HTTPS-Hauptdomain', () => {
  for (const [source, expected] of [
    ['https://radio-mischwerk.web.app/', 'https://radio-mischwerk.de/'],
    ['https://radio-mischwerk.web.app/index.html?quelle=alter-link#sendeplan', 'https://radio-mischwerk.de/index.html?quelle=alter-link#sendeplan'],
    ['http://radio-mischwerk.web.app:8080/?next=https://example.invalid#team', 'https://radio-mischwerk.de/?next=https://example.invalid#team'],
  ]) assert.deepEqual(redirect(source), [expected]);
});

test('Hauptdomain, Vorschau und ähnlich benannte fremde Hosts werden nicht umgeleitet', () => {
  for (const href of ['https://radio-mischwerk.de/#team', 'https://www.radio-mischwerk.de/',
    'http://127.0.0.1:18765/preview/?firebase=emulator#sendeplan', 'http://localhost:18765/preview/',
    'file:///homepage/index.html', 'https://radio-mischwerk.web.app.example.invalid/',
    'https://example.invalid/?host=radio-mischwerk.web.app']) assert.deepEqual(redirect(href), []);
});
