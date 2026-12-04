const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, signedRequest, projection, NOW } = require('../../../../test-support/relay-fixture.cjs');
const { fillAutoDJ } = require('../../../../functions-read/schedule-projection');
const editor = { uid: 'test-scheduleEditor', token: { email_verified: true } };
const admin = { uid: 'test-admin', token: { email_verified: true } };
const week = '2026-11-02';
function save(f, commandId, revision = 0, extra = {}, actor = editor) {
  return f.handlers.submitScheduleChange({ auth: actor, data: { commandId, operation: 'save', week,
    expectedRevision: revision, entry: { date: '2026-11-07', start: '12:00', end: '14:00', kind: 'live', timing: 'fixed', nick: 'Bärchen', topic: 'Grüße & Wünsche + Musik 🎵' }, ...extra } });
}
const plan = f => f.docs.get(`publicSchedules/${week}`);
const noRelay = f => assert.equal([...f.docs.keys()].some(key => key.startsWith('scheduleCommands/')), false);

test('Speichern bestätigt unmittelbar den gültigen Firebase-Plan ohne native Revision oder Auftrag', async () => {
  const f = fixture(), result = await save(f, 'scheduleDirectSave001');
  assert.equal(result.saved, true); assert.equal(result.state, 'applied'); assert.equal(result.delivery, 'public-json');
  assert.equal(result.firebaseRevision, 1); assert.equal(plan(f).scheduleDelivery, 'public-json');
  assert.equal(plan(f).knuddelsSyncState, null); assert.equal(plan(f).pendingCommandId, null);
  assert.equal(plan(f).entries[0].topic, 'Grüße & Wünsche + Musik 🎵');
  noRelay(f);
  const status = await f.handlers.getScheduleChangeStatus({ auth: editor, data: { commandId: result.commandId } });
  assert.equal(status.saved, true); assert.equal(status.state, 'applied'); assert.equal(status.resultMessage, 'Sendeplan gespeichert.');
  assert.equal((await f.call(signedRequest(projection()))).body.scheduleCommands.length, 0);
});

for (const timing of ['fixed', 'openEnd', 'allDay']) for (const kind of ['live', 'autodj']) {
  test(`Unveränderte Inhalte für ${kind}/${timing}, auch ohne frische Knuddelsverbindung`, async () => {
    const f = fixture();
    f.docs.set(`knuddelsRevisions/schedule-${week}`, { revision: 123, observedAt: f.Timestamp.fromMillis(NOW - 999999) });
    const entry = { date: '2026-11-07', start: timing === 'allDay' ? '00:00' : '12:00', end: timing === 'fixed' ? '14:00' : '',
      timing, kind, nick: kind === 'live' ? 'Bärchen' : 'MischWerk am Pult', topic: kind === 'live' ? 'Grüße 🎵' : 'MischWerk Radio Show' };
    const result = await save(f, `schedule_${kind}_${timing}`, 0, { entry });
    assert.equal(result.saved, true); assert.equal(plan(f).entries[0].timing, timing);
    assert.equal(plan(f).entries[0].moderator, entry.nick); assert.equal(plan(f).entries[0].topic, entry.topic); noRelay(f);
  });
}

test('Änderung, Nachtrag und Löschen aktualisieren AutoDJ unmittelbar aus derselben Quelle', async () => {
  const f = fixture();
  await save(f, 'scheduleCreate0001'); const firstId = plan(f).entries[0].id;
  await save(f, 'scheduleAppend0001', 1, { entry: { ...plan(f).entries[0], start: '16:00', end: '18:00', nick: 'Bärchen', topic: 'Abendprogramm' } });
  const rows = () => fillAutoDJ(week, plan(f).entries).filter(row => row.date === '2026-11-07');
  assert.deepEqual(rows().map(row => [row.start, row.end, row.kind]), [['00:00','12:00','autodj'],['12:00','14:00','live'],['14:00','16:00','autodj'],['16:00','18:00','live'],['18:00','00:00','autodj']]);
  await save(f, 'scheduleUpdate0001', 2, { id: firstId }); assert.equal(plan(f).entries[0].id, firstId);
  await f.handlers.submitScheduleChange({ auth: editor, data: { commandId: 'scheduleDelete0001', operation: 'delete', week, expectedRevision: 3, id: firstId } });
  assert.equal(plan(f).entries.some(row => row.id === firstId), false); assert.equal(f.docs.get(`scheduleEntryIds/${firstId}`).state, 'deleted');
  const other = plan(f).entries[0].id;
  await f.handlers.submitScheduleChange({ auth: editor, data: { commandId: 'scheduleDelete0002', operation: 'delete', week, expectedRevision: 4, id: other } });
  assert.deepEqual(rows().map(row => [row.timing, row.moderator, row.topic]), [['allDay','MischWerk am Pult','MischWerk Radio Show']]);
  assert.equal(plan(f).entries.length, 0); noRelay(f);
  await assert.rejects(save(f, 'scheduleDeletedId001', 5, { id: firstId }), { code: 'failed-precondition' });
});

test('Verlorene Antwort und spätere Wiederholung behalten denselben Beleg ohne doppelte Revision', async () => {
  const f = fixture(); const first = await save(f, 'scheduleReplay0001');
  await save(f, 'scheduleLaterSave001', 1);
  const repeated = await save(f, 'scheduleReplay0001');
  assert.equal(repeated.replayed, true); assert.equal(repeated.firebaseRevision, first.firebaseRevision);
  assert.equal(plan(f).revision, 2); assert.equal(plan(f).entries.length, 2); noRelay(f);
  await assert.rejects(save(f, 'scheduleReplay0001', 0, {}, admin), { code: 'already-exists' });
  await assert.rejects(save(f, 'scheduleReplay0001', 1), { code: 'already-exists' });
});

test('Firebase-Revisionskonflikt ändert weder Einträge noch Belege', async () => {
  const f = fixture(); await save(f, 'scheduleFirst0001'); const count = f.writes.length;
  await assert.rejects(save(f, 'scheduleConflict01'), { code: 'aborted' });
  assert.equal(f.writes.length, count); assert.equal(plan(f).revision, 1); noRelay(f);
});

test('Wochenwechsel speichert beide Wochen atomar ohne native Quittung und erhält vorhandene Zielsendungen', async () => {
  const f = fixture(); await save(f, 'scheduleMoveCreate1'); const oldId = plan(f).entries[0].id;
  f.docs.set('publicSchedules/2026-11-09', { source: 'firebase', revision: 7, entries: [{ id: 'other-show', date: '2026-11-10', start: '18:00', end: '20:00', kind: 'live', timing: 'fixed', moderator: 'AndererDJ', topic: 'Abend' }] });
  const moved = await save(f, 'scheduleMoveSave001', 1, { id: oldId, entry: { date: '2026-11-10', start: '12:00', end: '14:00', kind: 'live', timing: 'fixed', nick: 'Bärchen', topic: 'Neue Woche' } });
  assert.equal(moved.saved, true); assert.equal(moved.movedToWeek, '2026-11-09'); assert.notEqual(moved.newEntryId, oldId);
  assert.equal(plan(f).entries.length, 0); assert.equal(plan(f).revision, 2);
  const target = f.docs.get('publicSchedules/2026-11-09'); assert.equal(target.revision, 8); assert.equal(target.entries.length, 2);
  assert.equal(target.entries[0].id, 'other-show'); assert.equal(f.docs.get(`scheduleEntryIds/${oldId}`).state, 'deleted');
  noRelay(f);
});

test('Verspätete Knuddels-Sendeplanquittung verändert den gespeicherten Plan nicht', async () => {
  const f = fixture(); await save(f, 'scheduleLegacyBase1');
  const id = plan(f).entries[0].id;
  await save(f, 'scheduleReplaceOld01', 1, { id });
  const confirmed = JSON.stringify(plan(f)); const incoming = projection();
  incoming.scheduleResults = [{ commandId: 'scheduleLegacyPending1', state: 'rejected', revision: 100, reason: 'revision_conflict' }];
  const response = await f.call(signedRequest(incoming));
  assert.equal(response.body.scheduleCommands.length, 0); assert.equal(JSON.stringify(plan(f)), confirmed); noRelay(f);
});

test('Löschen benötigt ausschließlich ID und Revision, auch bei alten leeren Themen', async () => {
  const f = fixture([['publicSchedules/'+week, { source: 'firebase', revision: 0, entries: [{ id: 'mw_old_blank_topic', date: '2026-11-07', topic: '', moderator: 'Bärchen' }] }]]);
  const result = await f.handlers.submitScheduleChange({ auth: admin, data: { commandId: 'scheduleBlankDelete1', operation: 'delete', week, expectedRevision: 0, id: 'mw_old_blank_topic' } });
  assert.equal(result.saved, true); assert.equal(plan(f).entries.length, 0); noRelay(f);
});

test('Status ist privat; Admin darf vorhandene Belege lesen, fremde bestätigte Nutzer nicht', async () => {
  const f = fixture(); await save(f, 'schedulePrivate001', 0, {}, admin);
  await assert.rejects(f.handlers.getScheduleChangeStatus({ auth: editor, data: { commandId: 'schedulePrivate001' } }), { code: 'permission-denied' });
  assert.equal((await f.handlers.getScheduleChangeStatus({ auth: admin, data: { commandId: 'schedulePrivate001' } })).saved, true);
});

test('Ungültige Zeit und generierte AutoDJ-Kennung werden vor jeder Speicherung abgewiesen', async () => {
  const f = fixture();
  await assert.rejects(save(f, 'scheduleEqualTime01', 0, { entry: { date: '2026-11-07', start: '12:00', end: '12:00', kind: 'live', timing: 'fixed', nick: 'Bärchen', topic: 'Zeit' } }), { code: 'invalid-argument' });
  await assert.rejects(save(f, 'scheduleGenerated01', 0, { id: 'autodj_20261107_0_1440' }), { code: 'invalid-argument' });
  assert.equal(f.writes.length, 0);
});
