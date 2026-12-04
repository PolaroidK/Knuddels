const assert = require('node:assert/strict');

module.exports = async function scheduleCheck({ db, call, admin, editor, stranger, projectId, ports }) {
  assert.equal(projectId, 'demo-radio-mischwerk-team');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const monday = new Date(today + 'T00:00:00Z'); monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const week = monday.toISOString().slice(0, 10), next = new Date(monday); next.setUTCDate(next.getUTCDate() + 7);
  const targetWeek = next.toISOString().slice(0, 10);
  const prefix = 'jsonSchedule_' + Date.now() + '_'; let sequence = 0;
  const id = () => prefix + (++sequence);
  await db.doc(`knuddelsRevisions/schedule-${week}`).delete();
  await db.doc(`knuddelsRevisions/schedule-${targetWeek}`).delete();
  const payload = { commandId: id(), operation: 'save', week, expectedRevision: 0,
    entry: { date: today, start: '12:00', end: '14:00', kind: 'live', timing: 'fixed', nick: 'Beispielmoderation', topic: 'Grüße aus dem Teststudio' } };
  for (const token of [null, stranger]) assert.ok([401,403].includes((await call('submitScheduleChange', payload, token)).status));
  const saved = await call('submitScheduleChange', payload, editor);
  assert.equal(saved.status, 200, JSON.stringify(saved)); assert.equal(saved.result.saved, true); assert.equal(saved.result.delivery, 'public-json');
  const stored = (await db.doc(`publicSchedules/${week}`).get()).data();
  const entryId = stored.entries[0].id;
  const replay = await call('submitScheduleChange', payload, editor);
  assert.equal(replay.result.replayed, true); assert.equal((await db.doc(`publicSchedules/${week}`).get()).data().revision, 1);
  const pending = await db.collection('scheduleCommands').get(); assert.equal(pending.size, 0);
  assert.equal((await call('getScheduleChangeStatus', { commandId: payload.commandId }, admin)).result.saved, true);
  const http = async selected => {
    const response = await fetch(`http://127.0.0.1:${ports.functions}/${projectId}/europe-west3/getPublicScheduleHttp?week=${selected}`);
    assert.equal(response.status, 200); return response.json();
  };
  const publicPlan = await call('getPublicSchedule', { week });
  assert.deepEqual((await http(week)).entries, publicPlan.result.entries);
  assert.ok(publicPlan.result.entries.some(entry => entry.id === entryId));
  const raced = await Promise.all(['A','B'].map(topic => call('submitScheduleChange', { ...payload, commandId: id(), expectedRevision: 1,
    entry: { ...payload.entry, start: '16:00', end: '18:00', topic } }, editor)));
  assert.equal(raced.filter(result => result.status === 200).length, 1);
  assert.equal(raced.filter(result => result.error?.status === 'ABORTED').length, 1);
  const afterRace = (await db.doc(`publicSchedules/${week}`).get()).data();
  assert.equal(afterRace.revision, 2); assert.equal(afterRace.entries.length, 2);
  const move = await call('submitScheduleChange', { ...payload, commandId: id(), expectedRevision: 2, id: entryId,
    entry: { ...payload.entry, date: targetWeek } }, editor);
  assert.equal(move.status, 200); assert.equal(move.result.saved, true); assert.equal(move.result.targetRevision, 1);
  assert.equal((await db.doc(`publicSchedules/${week}`).get()).data().entries.some(entry => entry.id === entryId), false);
  const movedId = move.result.newEntryId;
  assert.ok((await http(targetWeek)).entries.some(entry => entry.id === movedId));
  const remove = (selected, revision, entry) => call('submitScheduleChange', { commandId: id(), operation: 'delete', week: selected, expectedRevision: revision, id: entry }, editor);
  assert.equal((await remove(targetWeek, 1, movedId)).result.saved, true);
  assert.equal((await remove(week, 3, afterRace.entries.find(entry => entry.id !== entryId).id)).result.saved, true);
  for (const selected of [week, targetWeek]) {
    const result = await http(selected); assert.equal(result.entries.length, 7);
    assert.ok(result.entries.every(entry => entry.generated && entry.timing === 'allDay' && entry.topic === 'MischWerk Radio Show' && entry.moderator === 'MischWerk am Pult'));
  }
  assert.equal((await db.collection('scheduleCommands').get()).size, 0);
  console.log('Sendeplan-Integration bestanden: bestätigtes Speichern ohne Knuddelsrevision, HTTP/Callable identisch, reale konkurrierende Transaktionen, Wiederholung, Wochenwechsel, Löschen und AutoDJ-Rückfall.');
};
