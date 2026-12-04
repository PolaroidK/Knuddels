// Schutztests für den persönlichen Katapult-Fortschritt: Speicherung, Serverprüfung der Wurffolge und Clientbestätigung.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { setup, person, proof } = require('../../hilfen/spiele/knuddelkatapult.fixture');

const KEY = 'hog:knuddelkatapult:progress:v1';
const event = (controller, user, action, data) => controller.handle(user, action, data, user.session);

test('speichert geprüfte Bestwerte je Person dauerhaft und prüft bestätigte Wiederholungen nicht erneut', () => {
  const r = setup(), a = person(1), b = person(2), controller = r.controller(), won = proof(r.api);
  event(controller, a, 'complete', { ...won, score: 999999 });
  assert.equal(r.store.load(a).scores['lantern-garden'], undefined); assert.ok(r.store.load(a).pending);
  r.flush();
  const reopened = r.controller().initial(a).progress;
  assert.equal(reopened.scores['lantern-garden'], won.score, 'Gespeichert wird die geprüfte, nicht die gemeldete Punktzahl.');
  assert.equal(reopened.currentLevel, 'glass-bridge');
  assert.equal(Object.keys(r.store.load(b).scores).length, 0);
  const queued = r.tasks.length; event(controller, a, 'complete', won);
  assert.equal(r.tasks.length, queued); assert.equal(r.messages.at(-1).data.score, won.score);
});

test('behält höhere Bestwerte und die neuere Levelauswahl und normalisiert beschädigte Altdaten begrenzt', () => {
  const r = setup(), a = person(1), controller = r.controller(), won = proof(r.api);
  a.getPersistence().setObject(KEY, { version: 1, currentLevel: 'lantern-garden', scores: { 'lantern-garden': 6000 } });
  event(controller, a, 'complete', won); event(controller, a, 'select', { id: 'select-21', levelId: 'stone-labyrinth' }); r.flush();
  const restored = r.api.createKatapultProgressStore().load(a);
  assert.equal(restored.scores['lantern-garden'], 6000); assert.equal(restored.currentLevel, 'stone-labyrinth');
  const c = person(3), scores = Object.fromEntries(r.api.HogKatapultLevelCatalog.list().map(level => [level.id, level.targets * 1000]));
  c.getPersistence().setObject(KEY, { version: 1, currentLevel: 'unknown', scores: { ...scores, unknown: 9999 } });
  const snapshot = r.controller().initial(c).progress;
  assert.equal(snapshot.currentLevel, 'lantern-garden'); assert.equal(Object.keys(snapshot.scores).length, 24);
  assert.equal(snapshot.scores.unknown, undefined); assert.ok(JSON.stringify(snapshot).length < 1500);
});

test('prüft eine angenommene Wurffolge nach Neustart oder Speicherfehler fertig, auch nach langer Ruhezeit', () => {
  const r = setup(), a = person(1), old = r.controller(), won = proof(r.api, { wait: 18000 });
  event(old, a, 'complete', won); old.stop(); r.flush();
  assert.ok(r.store.load(a).pending); assert.equal(Object.keys(r.store.load(a).scores).length, 0);
  event(r.controller(), a, 'connect', { id: 'reopen' });
  assert.ok(r.flush() < 100, 'Ruhezeiten erzeugen keine langen Serverjobs.');
  assert.equal(r.store.load(a).scores['lantern-garden'], won.score); assert.equal(r.store.load(a).pending, null);

  const failing = setup(), b = person(2), controller = failing.controller(), persistence = b.getPersistence(), write = persistence.setObject;
  event(controller, b, 'complete', proof(failing.api));
  persistence.setObject = () => { throw new Error('Testfehler'); }; failing.flush();
  assert.equal(failing.messages.at(-1).data.ok, false); assert.ok(failing.store.load(b).pending);
  persistence.setObject = write; event(controller, b, 'complete', proof(failing.api)); failing.flush();
  assert.equal(failing.store.load(b).scores['lantern-garden'], 3000);
});

test('speichert für fremde Sitzungen, ungültige Eingaben und verlorene Wurffolgen nichts', () => {
  const r = setup(), a = person(1), controller = r.controller();
  controller.handle(a, 'select', { id: 'foreign', levelId: 'glass-bridge' }, {});
  for (const data of [{ id: 'bad', levelId: '__proto__', shots: [] }, { id: 'bad', levelId: 'lantern-garden', shots: [[25, 100]] },
    { id: 'bad', levelId: 'lantern-garden', shots: [[25, Infinity, 0, 2]] }, { id: 'bad', levelId: 'lantern-garden', shots: [[25, 100, 0, 500]] },
    { id: 'bad', padding: 'x'.repeat(1001) }]) event(controller, a, 'complete', data);
  event(controller, a, 'select', { id: 'unknown', levelId: 'unknown' });
  assert.equal(Object.keys(a.objects).length, 0); assert.equal(r.tasks.length, 0);
  const lost = proof(r.api, { id: 'fake-win', shots: [[70, 15]] });
  event(controller, a, 'complete', { ...lost, score: 999999 }); r.flush();
  assert.equal(Object.keys(r.store.load(a).scores).length, 0); assert.equal(r.messages.at(-1).data.invalid, true);
});

function client() {
  const sent = [], ready = [], timers = new Map(), elements = { 'save-status': {}, 'save-retry': {}, 'save-state': {} };
  let listener, number = 0;
  const context = vm.createContext({ Client: { pageData: {} }, document: { getElementById: id => elements[id] }, HogClientRandom: { token: () => 'test' }, addEventListener() {},
    setTimeout: callback => { timers.set(++number, callback); return number; }, clearTimeout: id => timers.delete(id),
    HogClientTransport: { scope: () => ({ available: () => true, listen: (type, callback) => { listener = callback; }, send: (action, data) => { sent.push({ action, data: JSON.parse(JSON.stringify(data)) }); return true; } }) } });
  vm.runInContext('window=this;', context);
  const src = path.resolve(__dirname, '../../../src');
  for (const name of ['PrecisionLevels', 'BastionLevels', 'MasterLevels', 'LevelCatalog', 'ProgressState']) vm.runInContext(fs.readFileSync(path.join(src, 'backend/games/knuddelkatapult/domain/Katapult' + name + '.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(src, 'client/games/knuddelkatapult/app/katapult-progress.js'), 'utf8'), context);
  const progress = context.HogKatapultProgress.create((id, scores) => ready.push({ id, scores }));
  return { progress, sent, ready, elements, timers, reply: (extra = {}) => listener({ id: sent.at(-1).data.id, ok: true, ...extra }), listener: data => listener(data),
    timeout() { const [id, callback] = timers.entries().next().value; timers.delete(id); callback(); } };
}
const saved = { version: 1, currentLevel: 'stone-labyrinth', scores: { 'lantern-garden': 4475 } };

test('der Client meldet keine eigenen Punkte, wiederholt Speicheranfragen idempotent und senkt keine Bestwerte', () => {
  const c = client(); c.progress.start(); c.reply({ progress: saved });
  assert.equal(c.ready[0].id, 'stone-labyrinth');
  let verified; c.progress.complete('glass-bridge', [[25, 100, 0, 2]], 999999, score => { verified = score; });
  assert.equal(c.sent.at(-1).data.score, undefined);
  c.reply({ pending: true }); c.reply({ score: 4600, progress: { ...saved, scores: { ...saved.scores, 'glass-bridge': 4600 } } });
  assert.equal(verified, 4600);
  c.progress.select('twin-forts'); const id = c.sent.at(-1).data.id;
  c.timeout(); assert.equal(c.elements['save-retry'].hidden, false);
  c.elements['save-retry'].onclick(); assert.equal(c.sent.at(-1).data.id, id);
  c.reply({ progress: saved }); assert.equal(c.elements['save-retry'].hidden, true);
  c.listener({ id: 'newer', ok: true, progress: { ...saved, scores: { 'lantern-garden': 5000 } } });
  c.listener({ id: 'older', ok: true, progress: saved });
  assert.equal(c.ready[0].scores['lantern-garden'], 5000);
});
