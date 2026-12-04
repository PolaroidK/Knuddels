const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fillAutoDJ}=require('../../../schedule-projection');
const week='2026-11-09';
const entry=(id,date,start,end,extra={})=>({id,date,start,end,week,kind:'live',timing:'fixed',moderator:'Beispielmoderation',topic:'Beispielsendung',until:null,...extra});
const forDay=(rows,date)=>rows.filter(row=>row.date===date);
test('Leere Wochen sind vollständig mit sieben stabilen AutoDJ-Tagen belegt',()=>{
  const rows=fillAutoDJ(week,[]);assert.equal(rows.length,7);
  assert.equal(new Set(rows.map(row=>row.id)).size,7);
  assert.deepEqual(fillAutoDJ(week,[]),rows);
  for(const row of rows){assert.equal(row.start,'00:00');assert.equal(row.end,'00:00');assert.equal(row.timing,'allDay');assert.equal(row.moderator,'MischWerk am Pult');}
});
test('AutoDJ füllt Lücken vor, zwischen und nach Live-Sendungen; Originale bleiben bearbeitbar',()=>{
  const a=entry('a',week,'12:00','14:00'),b=entry('b',week,'16:00','18:00');
  const rows=forDay(fillAutoDJ(week,[a,b]),week);
  assert.deepEqual(rows.map(row=>[row.start,row.end,row.kind]),[['00:00','12:00','autodj'],['12:00','14:00','live'],['14:00','16:00','autodj'],['16:00','18:00','live'],['18:00','00:00','autodj']]);
  assert.equal(rows[1],a);assert.equal(rows[3],b);
});
test('Direkt anschließende, ganztägige und überlappende Sendungen erzeugen keine doppelten AutoDJ-Zeiten',()=>{
  const rows=forDay(fillAutoDJ(week,[entry('a',week,'00:00','12:00'),entry('b',week,'12:00','00:00'),entry('c',week,'16:00','20:00')]),week);
  assert.equal(rows.filter(row=>row.kind==='autodj').length,0);
  assert.equal(forDay(fillAutoDJ(week,[entry('all',week,'00:00','00:00',{timing:'allDay'})]),week).length,1);
});
test('Sendungen über Mitternacht und mit offenem Ende lassen belegte Bereiche frei',()=>{
  const rows=fillAutoDJ(week,[entry('night',week,'22:00','02:00')]);
  assert.deepEqual(forDay(rows,'2026-11-10').map(row=>[row.start,row.end]),[['02:00','00:00']]);
  const until=Date.parse('2026-11-10T03:00:00Z')/60000;
  const open=fillAutoDJ(week,[entry('open',week,'20:00','',{timing:'openEnd',until})]);
  assert.deepEqual(forDay(open,'2026-11-10').map(row=>[row.start,row.end]),[['03:00','00:00']]);
});
test('Zivile Tage bleiben auch in der Woche der Zeitumstellung vollständig; ungültige Grenzen schlagen fehl',()=>{
  assert.equal(fillAutoDJ('2026-10-19',[]).length,7);
  assert.throws(()=>fillAutoDJ(week,[entry('bad',week,'12:00','12:00')]));
  assert.throws(()=>fillAutoDJ(week,[entry('bad',week,'12:00','',{timing:'openEnd',until:1})]));
});
