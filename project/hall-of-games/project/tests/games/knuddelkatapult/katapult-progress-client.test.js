const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function client(online = true) {
  const sent = [], ready = [], timers = new Map(), elements = { 'save-status': {}, 'save-retry': {}, 'save-state': {} };
  let listener, number = 0, accepts = true;
  const context = vm.createContext({ Client: { pageData: {} }, document: { getElementById: id => elements[id] },
    HogClientRandom: { token: () => 'test' }, addEventListener: () => {},
    setTimeout: callback => { timers.set(++number, callback); return number; }, clearTimeout: id => timers.delete(id),
    HogClientTransport: { scope: () => ({ available: () => online, listen: (type, callback) => { listener = callback; },
      send: (action, data) => { sent.push({ action, data: JSON.parse(JSON.stringify(data)) }); return accepts; } }) }
  });
  vm.runInContext('window=this;', context);
  const backend = path.resolve(__dirname, '../../../src/backend/games/knuddelkatapult/domain');
  for (const name of ['PrecisionLevels','BastionLevels','MasterLevels','LevelCatalog','ProgressState']) { vm.runInContext(fs.readFileSync(path.join(backend, 'Katapult' + name + '.js'), 'utf8'), context); }
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../../src/client/games/knuddelkatapult/app/katapult-progress.js'), 'utf8'), context);
  const progress = context.HogKatapultProgress.create((id, scores) => ready.push({ id, scores }));
  function response(extra = {}) { listener({ id: sent.at(-1).data.id, ok: true, ...extra }); }
  return { progress, sent, ready, elements, response, listener: data => listener(data), timers,
    accepts: value => { accepts = value; }, timeout: () => { const [id, callback] = timers.entries().next().value; timers.delete(id); callback(); } };
}
const saved = { version: 1, currentLevel: 'stone-labyrinth', scores: { 'lantern-garden': 4475 } };

test('Erst die persönliche Serverantwort wählt den fortzusetzenden Level', () => {
  const c = client(); c.progress.start(); assert.equal(c.ready.length, 0);
  c.response({ progress: saved });
  assert.equal(c.ready[0].id, 'stone-labyrinth'); assert.equal(c.ready[0].scores['lantern-garden'], 4475);
  assert.equal(c.elements['save-status'].textContent, ''); assert.equal(c.elements['save-state'].hidden, true);
  assert.match(c.progress.text(), /gespeichert/); assert.equal(c.timers.size, 0);
});

test('Eine offene Prüfung beim Wiederöffnen blockiert die Startantwort nicht', () => {
  const c = client(); c.progress.start(); c.response({ progress: saved, pending: true });
  assert.equal(c.ready.length, 1); assert.equal(c.timers.size, 0);
  c.listener({ id: 'old-proof', ok: true, progress: saved });
  assert.match(c.progress.text(), /gespeichert/);
});

test('Ein Sieg wartet auf Speicherbestätigung und versendet keine erfundenen Clientpunkte', () => {
  const c = client(); c.progress.start(); c.response({ progress: saved });
  let verified;
  c.progress.complete('glass-bridge', [[25,100,0,2]], 999999, score => { verified = score; });
  assert.equal(c.sent.at(-1).action, 'complete'); assert.equal(c.sent.at(-1).data.score, undefined);
  c.response({ pending: true }); assert.equal(c.timers.size, 1);
  c.response({ score: 4600, progress: { ...saved, scores: { ...saved.scores, 'glass-bridge': 4600 } } });
  assert.equal(verified, 4600, 'Ergebnis und gespeicherter Bestwert verwenden die geprüfte Punktzahl.');
  assert.equal(c.ready[0].scores['glass-bridge'], 4600); assert.equal(c.timers.size, 0);
});

test('Zeitüberschreitung und Wiederholung verwenden dieselbe idempotente Speicheranfrage', () => {
  const c = client(); c.progress.start(); c.response({ progress: saved });
  c.progress.select('glass-bridge'); const id = c.sent.at(-1).data.id;
  c.timeout(); assert.equal(c.elements['save-retry'].hidden, false);
  assert.equal(c.elements['save-state'].hidden, false);
  c.elements['save-retry'].onclick(); assert.equal(c.sent.at(-1).data.id, id);
  c.response({ progress: saved }); assert.equal(c.elements['save-retry'].hidden, true);
});

test('Eine verspätete Bestätigung beendet den Fehlerzustand und alte Antworten senken keine Bestwerte', () => {
  const c = client(); c.progress.start(); c.response({ progress: saved });
  c.progress.select('glass-bridge'); c.timeout(); c.response({ progress: saved });
  assert.equal(c.elements['save-retry'].hidden, true);
  c.listener({ id: 'newer', ok: true, progress: { ...saved, scores: { 'lantern-garden': 5000 } } });
  c.listener({ id: 'older', ok: true, progress: saved });
  assert.equal(c.ready[0].scores['lantern-garden'], 5000);
});

test('Ausstehende Siege bleiben vor der neuesten Levelauswahl in der Warteschlange', () => {
  const c = client(); c.progress.start(); c.response({ progress: saved });
  c.progress.complete('glass-bridge', [[25,100,0,2]], 4600);
  c.progress.select('twin-forts'); c.progress.select('stone-labyrinth');
  c.response({ progress: saved });
  assert.equal(c.sent.at(-1).action, 'select'); assert.equal(c.sent.at(-1).data.levelId, 'stone-labyrinth');
});

test('Versandfehler bleiben sichtbar und die lokale Vorschau verspricht keinen Spielerspeicher', () => {
  const c = client(); c.accepts(false); c.progress.start();
  assert.equal(c.ready.length, 1); assert.match(c.progress.text(), /Noch nicht gespeichert/);
  const local = client(false); local.progress.start(); local.progress.complete('glass-bridge', [], 4600);
  assert.equal(local.sent.length, 0); assert.equal(local.ready[0].scores['glass-bridge'], 4600);
  assert.match(local.progress.text(), /ohne Spielerspeicher/);
});
