// Stufe 4: Abnahme in echtem Rhino 1.7.7.2 und 1.9.1 (Java 11+). Geprüft wird nur, was Node nicht nachbilden kann:
// Signaturvektoren mit Java-Strings, native Stringwrapper beim /update und Unicode-/Regexverhalten der Wunschprüfung.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('Rhino-Suiten laufen in beiden Engines', () => {
  // Unter dem Testrunner liegt TEMP im Bereichs-Build; --download holt die SHA-geprüften JARs dorthin.
  const result = spawnSync(process.execPath, [path.join(__dirname, '../../tools/checks/rhino.cjs'), '--download'],
    { cwd: path.resolve(__dirname, '../..'), encoding: 'utf8', windowsHide: true, timeout: 600000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal((result.stdout.match(/SHA-256 verifiziert/g) || []).length, 2, result.stdout);
});
