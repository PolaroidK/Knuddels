// Öffentliche Tagesansicht: nativer GET der Website-Schnittstelle, Fehlerfälle und späte Antworten.
const test = require('node:test'), assert = require('node:assert/strict');
const { createHarness, persistence } = require('../../hilfen/knuddels.cjs');
const base = 'https://radio-mischwerk.web.app/api/public-schedule?week=';
const plain = value => JSON.parse(JSON.stringify(value));
function fixture(options = {}) {
  const calls = [], store = persistence(); let runtime;
  const h = createHarness(store, { now:options.now, serverMethods: { getExternalServerAccess: () => ({
    canAccessURL: () => options.allowed !== false,
    getURL(target, callbacks) { calls.push({ target, callbacks }); if (options.throwGet) throw Error('private'); }
  }) }, configureModules(c) {
    const attach = c.MischWerkModules.attachScheduleDay;
    c.MischWerkModules.attachScheduleDay = r => { attach(r); runtime = r; };
  } });
  const person = h.user(71, 'Hörer'), session = h.open(person);
  const date = runtime.scheduleToday(), week = runtime.scheduleWeek(date);
  let sequence = 0;
  const body = (entries = [], changes = {}) => ({ version:1, ok:true, ready:true, week, today:date,
    days:Array.from({length:7}, (_,i) => runtime.scheduleDay(week,i)), revision:0, entries, ...changes });
  const row = (changes = {}) => ({ id:'public-row', week, date, start:'12:00', end:'14:00', until:null,
    kind:'live', timing:'fixed', moderator:'Otterchen', topic:'Öffentlicher Webtitel', ...changes });
  return {h, store, runtime, calls, person, session, date, week, body, row,
    read(day = date, page = 0, who = person, surface = session, extra = {}) {
      h.event(who, surface, 'mw:schedule.day', {requestId:'public-'+(++sequence), date:day, page, ...extra}); return surface.events;
    },
    reply(value = body(), status = 200, target = calls.at(-1)?.target, failure = false, index = calls.length-1) {
      calls[index].callbacks[failure?'onFailure':'onSuccess'](typeof value === 'string' ? value : JSON.stringify(value),
        { getResponseCode:() => status, getURLString:() => target }); return session.events;
    },
    data: () => session.events.findLast(e => e.type === 'mw:schedule.data')?.data,
    error: () => session.events.findLast(e => e.type === 'mw:schedule.result')?.data
  };
}
test('Öffentliche Tagesansicht liest JSON per nativem GET ohne aktivierte Statusverbindung oder Kalendercommit', () => {
  const f = fixture(); const before = JSON.stringify(f.store.data);
  f.read(); assert.equal(f.data(), undefined, 'Ohne HTTP-Antwort gibt es keinen bestätigten Tag');
  assert.equal(f.calls.length, 1); assert.equal(f.calls[0].target, base+f.week);
  f.reply(f.body([f.row()]));
  assert.equal(f.data().source, 'homepage'); assert.equal(f.data().entries[0].topic, 'Öffentlicher Webtitel');
  assert.equal(f.data().entries[0].nick, 'Otterchen'); assert.equal(JSON.stringify(f.store.data),before);
  assert.doesNotMatch(JSON.stringify(f.data()), /public-row|userId|firebaseId|relayBindings|syncSecret/);
});
for(const kind of ['http','redirect','failure','invalid','not-ready','wrong-week','oversized','bad-entry','duplicate','bad-days','control','long-title']) {
  test('Öffentlicher Abruf weist '+kind+' als Fehler ab und bestätigt keinen leeren Tag', () => {
    const f=fixture();let body=f.body([f.row()]),status=200,target;
    if(kind==='http')status=503;if(kind==='redirect')target='https://other.invalid/';if(kind==='invalid')body='<html>Fehler</html>';
    if(kind==='not-ready')body.ready=false;if(kind==='wrong-week')body.week='2020-01-06';if(kind==='oversized')body=' '.repeat(131073);
    if(kind==='bad-entry')body.entries[0].date='2026-02-30';if(kind==='duplicate')body.entries.push({...body.entries[0]});
    if(kind==='bad-days')body.days.pop();if(kind==='control')body.entries[0].topic='Web\nTitel';if(kind==='long-title')body.entries[0].topic='Ä'.repeat(81);
    f.read();f.reply(body,status,target||f.calls[0].target,kind==='failure');assert.equal(f.data(),undefined);assert.equal(f.error().ok,false);
    assert.doesNotMatch(JSON.stringify(f.error()),/other.invalid|<html>|Web\\n|private/);
    f.read();assert.equal(f.calls.length,2,'Fehler wird nicht als gültiger Cache gespeichert');
  });
}
test('Timeout verwirft späte und doppelte Callbacks, ohne einen neuen Auftrag zu beenden', () => {
  const f=fixture();f.read();f.h.advance(10000);assert.equal(f.error().ok,false);f.read();
  f.reply(f.body([f.row({topic:'Alt'})]),200,f.calls[0].target,false,0);assert.equal(f.data(),undefined);
  f.reply(f.body([f.row({topic:'Neu'})]));assert.equal(f.data().entries[0].topic,'Neu');
  f.reply(f.body([f.row({topic:'Doppelt'})]));assert.equal(f.data().entries[0].topic,'Neu');
});
