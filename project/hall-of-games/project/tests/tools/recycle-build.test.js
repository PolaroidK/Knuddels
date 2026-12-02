const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { recycleBuild, withRetries, RETRY_PAUSES } = require('../../tools/recycleBuild');
const { BUILD_ROOT } = require('../../tools/areaPaths');

// Die Versuche laufen gegen einen nachgebildeten Papierkorb; auch in der CI gilt der Papierkorbweg.
function fixture(t) {
  const saved = process.env.GITHUB_ACTIONS, temporary = path.join(BUILD_ROOT, 'test-temp');
  fs.mkdirSync(temporary, { recursive: true });
  const target = fs.mkdtempSync(path.join(temporary, 'hog-recycle-test-'));
  fs.writeFileSync(path.join(target, 'inhalt.txt'), 'erhalten');
  delete process.env.GITHUB_ACTIONS;
  t.after(() => {
    if (saved !== undefined) process.env.GITHUB_ACTIONS = saved;
    recycleBuild(target);
  });
  return target;
}

test('wiederholt einen vorübergehend abgelehnten Papierkorbaufruf mit begrenzten Pausen', t => {
  const target = fixture(t), pauses = [], parked = target + '-verschoben';
  let calls = 0;
  t.after(() => recycleBuild(parked));
  recycleBuild(target, {
    pause: milliseconds => pauses.push(milliseconds),
    run: () => {
      calls += 1;
      if (calls < 3) throw new Error('Diese Funktion wird vom System nicht unterstützt');
      fs.renameSync(target, parked);
    }
  });
  assert.equal(calls, 3);
  assert.deepEqual(pauses, RETRY_PAUSES.slice(0, 2));
  assert.equal(fs.readFileSync(path.join(parked, 'inhalt.txt'), 'utf8'), 'erhalten');
});

test('meldet einen dauerhaften Papierkorbfehler und löscht nicht ersatzweise endgültig', t => {
  const target = fixture(t), pauses = [];
  let calls = 0;
  assert.throws(() => recycleBuild(target, {
    pause: milliseconds => pauses.push(milliseconds),
    run: () => { calls += 1; throw new Error('Papierkorb nicht verfügbar ' + calls); }
  }), /Papierkorb nicht verfügbar 4/);
  assert.equal(calls, RETRY_PAUSES.length + 1);
  assert.deepEqual(pauses, RETRY_PAUSES);
  assert.equal(fs.readFileSync(path.join(target, 'inhalt.txt'), 'utf8'), 'erhalten');
});

test('bricht ohne Wiederholung ab, wenn das Ziel nach dem Fehler nicht mehr besteht', () => {
  let calls = 0;
  assert.throws(() => withRetries(() => { calls += 1; throw new Error('unklar'); },
    path.join(BUILD_ROOT, 'test-temp', 'nicht-vorhanden'), () => assert.fail('Keine Pause erwartet.')), /unklar/);
  assert.equal(calls, 1);
});

test('wiederholt erfolgreiche Aufrufe nicht und lehnt Ziele außerhalb des Ausgabeorts ohne Aufruf ab', t => {
  const target = fixture(t);
  let calls = 0;
  recycleBuild(target, { run: () => { calls += 1; }, pause: () => assert.fail('Keine Pause erwartet.') });
  assert.equal(calls, 1);
  assert.throws(() => recycleBuild(__dirname, { run: () => { calls += 1; } }), /Ungültiger temporärer Buildpfad/);
  assert.equal(calls, 1);
});
