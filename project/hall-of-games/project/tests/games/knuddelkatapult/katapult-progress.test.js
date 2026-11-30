const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const directory = path.resolve(__dirname, '../../../src/backend/games/knuddelkatapult');
function runtime() {
  const tasks = [], messages = [], context = vm.createContext({ HOG: { game: {}, core: {
    viewSessions: { owns: (user, owner, session) => session === user.session },
    sendSessionEvent: (session, type, data, limit) => { assert.ok(JSON.stringify(data).length < limit); messages.push({ session, data: JSON.parse(JSON.stringify(data)) }); }
  } } });
  for (const name of ['Bodies','Contacts','Solver','PrecisionLevels','BastionLevels','MasterLevels','LevelCatalog','Level','Match','ProgressState']) {
    vm.runInContext(fs.readFileSync(path.join(directory, 'domain/Katapult' + name + '.js'), 'utf8'), context);
  }
  for (const file of ['KatapultProgressStore', 'KatapultVerification', 'KatapultProgressController']) { vm.runInContext(fs.readFileSync(path.join(directory, file + '.js'), 'utf8'), context); }
  const api = context.HOG.game, store = api.createKatapultProgressStore();
  function controller() { return api.createKatapultProgressController(store, api.createKatapultVerification(callback => tasks.push(callback))); }
  function flush() { let calls = 0; while (tasks.length) { assert.ok(++calls < 1000); tasks.shift()(); } return calls; }
  return { api, store, controller, flush, messages, tasks };
}
function person(id) {
  const objects = {}, persistence = { getObject: (key, fallback) => objects[key] ? JSON.parse(JSON.stringify(objects[key])) : fallback,
    setObject: (key, value) => { objects[key] = JSON.parse(JSON.stringify(value)); } };
  return { session: {}, getUserId: () => id, getPersistence: () => persistence, objects };
}
function proof(api, id = 'win-1', wait = 0) {
  const game = api.HogKatapultMatch.create('lantern-garden'), shots = [];
  for (const [angle, power] of [[25,100],[35,100]]) {
    for (let tick = 0; tick < wait; tick++) { game.step(); }
    shots.push([angle, power, game.ticks, game.world.time]); game.launch(angle, power);
    let ticks = 0; while (game.phase === 'flight' && ticks++ < 5400) { game.step(); }
  }
  assert.equal(game.result, 'won');
  return { id, levelId: 'lantern-garden', shots, score: game.score };
}
function event(controller, user, action, data) { controller.handle(user, action, data, user.session); }

test('Fortschritt und Bestwert überstehen eine neue Instanz und bleiben je Spieler getrennt', () => {
  const r = runtime(), a = person(1), b = person(2), controller = r.controller(), won = proof(r.api);
  event(controller, a, 'select', { id: 'select-1', levelId: 'lantern-garden' });
  event(controller, a, 'complete', { ...won, score: 999999 });
  assert.equal(r.store.load(a).scores['lantern-garden'], undefined);
  assert.ok(r.store.load(a).pending); assert.ok(r.flush() > 1);
  const reopened = r.controller().initial(a).progress;
  assert.equal(reopened.scores['lantern-garden'], won.score); assert.equal(reopened.currentLevel, 'glass-bridge');
  assert.equal(Object.keys(r.store.load(b).scores).length, 0);
  assert.equal(r.store.load(b).currentLevel, 'lantern-garden');
  const before = r.tasks.length; event(controller, a, 'complete', won);
  assert.equal(r.tasks.length, before, 'Bestätigte Wiederholungen werden nicht erneut simuliert.');
  assert.equal(r.messages.at(-1).data.score, won.score);
});

test('Ein neues Speicherobjekt behält höhere Bestwerte und überschreibt keine neuere Levelauswahl', () => {
  const r = runtime(), a = person(1), controller = r.controller(), won = proof(r.api);
  a.getPersistence().setObject('hog:knuddelkatapult:progress:v1', { version: 1, currentLevel: 'lantern-garden', scores: { 'lantern-garden': 6000 } });
  event(controller, a, 'complete', won);
  event(controller, a, 'select', { id: 'select-21', levelId: 'stone-labyrinth' }); r.flush();
  const restored = r.api.createKatapultProgressStore().load(a);
  assert.equal(restored.scores['lantern-garden'], 6000); assert.equal(restored.currentLevel, 'stone-labyrinth');
  event(controller, a, 'complete', won);
  assert.equal(r.messages.at(-1).data.score, won.score, 'Der alte Bestwert ist nicht das Ergebnis dieses Versuchs.');
});

test('Nach einem Serverneustart wird eine bereits angenommene Wurffolge fertig geprüft', () => {
  const r = runtime(), a = person(1), old = r.controller(), won = proof(r.api);
  event(old, a, 'complete', won); old.stop(); r.flush();
  assert.ok(r.store.load(a).pending); assert.equal(Object.keys(r.store.load(a).scores).length, 0);
  event(r.controller(), a, 'connect', { id: 'reopen' }); r.flush();
  assert.equal(r.store.load(a).scores['lantern-garden'], won.score); assert.equal(r.store.load(a).pending, null);
});

test('Eine neue Ansicht erhält die Bestätigung einer bereits laufenden Prüfung', () => {
  const r = runtime(), a = person(1), controller = r.controller(), won = proof(r.api);
  event(controller, a, 'complete', won); a.session = {};
  event(controller, a, 'connect', { id: 'new-session' }); r.flush();
  assert.equal(r.messages.at(-1).session, a.session);
  assert.equal(r.messages.at(-1).data.progress.scores['lantern-garden'], won.score);
});

test('Wartezeiten zwischen Würfen werden exakt berücksichtigt und schlafende Zeit wird übersprungen', () => {
  const r = runtime(), a = person(1), won = proof(r.api, 'with-wait', 18000);
  event(r.controller(), a, 'complete', won);
  assert.ok(r.flush() < 100, 'Lange Ruhezeiten dürfen keine langen Serverjobs erzeugen.');
  assert.equal(r.store.load(a).scores['lantern-garden'], won.score);
});

test('Fremde Sitzungen, unbekannte Level, falsche Typen und übergroße Eingaben speichern nichts', () => {
  const r = runtime(), a = person(1), controller = r.controller();
  controller.handle(a, 'select', { id: 'foreign', levelId: 'glass-bridge' }, {});
  for (const data of [{ id: 'bad', levelId: '__proto__', shots: [] }, { id: 'bad', levelId: 'lantern-garden', shots: [[25,100]] },
    { id: 'bad', levelId: 'lantern-garden', shots: [[25,Infinity,0,2]] }, { id: 'bad', levelId: 'lantern-garden', shots: [[25,100,-1,2]] },
    { id: 'bad', levelId: 'lantern-garden', shots: [[25,100,0,500]] }, { id: 'bad', padding: 'x'.repeat(1001) }]) { event(controller, a, 'complete', data); }
  event(controller, a, 'select', { id: 'unknown', levelId: 'unknown' });
  assert.equal(Object.keys(a.objects).length, 0); assert.equal(r.tasks.length, 0);
});

test('Eine tatsächlich verlorene Wurffolge erhält keinen Bestwert und keinen Sieg', () => {
  const r = runtime(), a = person(1);
  event(r.controller(), a, 'complete', { id: 'fake-win', levelId: 'lantern-garden', shots: [[70,15,0,2]], score: 999999 }); r.flush();
  assert.equal(Object.keys(r.store.load(a).scores).length, 0);
  assert.equal(r.messages.at(-1).data.invalid, true);
});

test('Ein Speicherfehler wird gemeldet, ohne die angenommene Wurffolge zu verlieren', () => {
  const r = runtime(), a = person(1), controller = r.controller(), won = proof(r.api);
  event(controller, a, 'complete', won);
  const persistence = a.getPersistence(), write = persistence.setObject;
  persistence.setObject = () => { throw new Error('Testfehler'); }; r.flush();
  assert.equal(r.messages.at(-1).data.ok, false); assert.ok(r.store.load(a).pending);
  persistence.setObject = write; event(controller, a, 'complete', won); r.flush();
  assert.equal(r.store.load(a).scores['lantern-garden'], won.score);
});

test('Beschädigte Altdaten werden begrenzt normalisiert; vollständige persönliche Daten bleiben klein', () => {
  const r = runtime(), a = person(1), levels = r.api.HogKatapultLevelCatalog.list(), scores = {};
  levels.forEach(level => { scores[level.id] = level.targets * 1000; });
  a.getPersistence().setObject('hog:knuddelkatapult:progress:v1', { version: 1, currentLevel: 'unknown', scores: { ...scores, unknown: 9999 } });
  const snapshot = r.controller().initial(a).progress;
  assert.equal(snapshot.currentLevel, 'lantern-garden'); assert.equal(Object.keys(snapshot.scores).length, 24);
  assert.ok(JSON.stringify(snapshot).length < 1500); assert.equal(snapshot.scores.unknown, undefined);
});
