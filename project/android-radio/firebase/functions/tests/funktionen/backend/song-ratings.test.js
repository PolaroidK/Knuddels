const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createSongRatings}=require('../../../song-ratings');
const {monthKey}=require('../../../song-rating-contract');
function fixture(){
  const docs=new Map();let queue=Promise.resolve(),clock=Date.parse('2026-11-10T12:00:00Z'),failHistory=false,failWrite=false,reads=0,offset=0;
  const snapshot=path=>({id:path.split('/').at(-1),exists:docs.has(path),data:()=>docs.get(path)});
  const collection=(path,filter)=>({where:(key,operation,value)=>collection(path,[key,value]),get:async()=>({docs:[...docs.keys()]
    .filter(key=>key.startsWith(path+'/')&&key.split('/').length===path.split('/').length+1&&(!filter||docs.get(key)[filter[0]]===filter[1])).map(snapshot)})});
  const db={doc:path=>({path,get:async()=>{reads++;return snapshot(path);}}),collection,
    runTransaction:async action=>{
      const result=queue.then(async()=>{const writes=[];const transaction={get:async ref=>{assert.equal(writes.length,0);reads++;return snapshot(ref.path);},
        set:(ref,data)=>writes.push([ref.path,data]),update:(ref,data)=>writes.push([ref.path,{...docs.get(ref.path),...data}]),delete:ref=>writes.push([ref.path,null])};
        const value=await action(transaction);if(failWrite)throw new Error('write_failed');for(const [path,data] of writes){if(data===null)docs.delete(path);else docs.set(path,data);}return value;});
      queue=result.catch(()=>{});return result;
    }};
  class HttpsError extends Error{constructor(code,message){super(message);this.code=code;}}
  const api=createSongRatings({db,HttpsError,Timestamp:{fromMillis:ms=>({toMillis:()=>ms})},now:()=>clock,
    canViewCharts:async uid=>uid==='test-admin'||uid==='view-only',
    canManageCharts:async uid=>uid==='test-admin'||uid==='manage-only',
    loadHistory:async()=>{if(failHistory)throw new Error('history_unavailable');return Array.from({length:12},(_,i)=>({timestamp:clock/1000-60*(i+1),metadata:{song:`Beispielband - Titel ${i+offset}`}}));}});
  const request=(uid,data={})=>({auth:uid?{uid,token:{email_verified:true}}:null,data});
  const submit=async(uid,id,stars,commandId=randomUUID(),month=monthKey(clock))=>api.submit(request(uid,{commandId,month,songId:id,stars}));
  return{api,docs,request,submit,now:value=>{clock=Date.parse(value);},shiftHistory:()=>{offset=100;clock+=6000;},failHistory:()=>{failHistory=true;},failWrite:()=>{failWrite=true;},get reads(){return reads;}};
}
test('Auswertung und Sichtbarkeit sind unabhängig voneinander freigegeben',async()=>{
  const f=fixture();
  assert.ok((await f.api.months(f.request('view-only'))).months.length);
  await assert.rejects(f.api.setVisibility(f.request('view-only',{visible:false})),{code:'permission-denied'});
  await assert.rejects(f.api.months(f.request('manage-only')),{code:'permission-denied'});
  await assert.rejects(f.api.monthlyReport(f.request('manage-only',{month:'2026-11'})),{code:'permission-denied'});
  assert.equal((await f.api.setVisibility(f.request('manage-only',{visible:false}))).visible,false);
});
test('Bewertungsänderungen benötigen Auth; Monatsdaten verlangen die bestätigte Admin-UID und vertrauen keinen Rollenclaims',async()=>{
  const f=fixture();await assert.rejects(f.api.submit(f.request(null)),{code:'unauthenticated'});assert.equal(f.reads,0);
  for(const uid of ['test-editor','fremd']){const req=f.request(uid);req.auth.token.role='admin';await assert.rejects(f.api.months(req),{code:'permission-denied'});}
  const req=f.request('test-admin');req.auth.token.email_verified=false;await assert.rejects(f.api.months(req),{code:'permission-denied'});
  assert.equal(f.reads,0);assert.equal(f.docs.size,0);
});
test('Nur der bestätigte Admin ändert die zentrale Reitersichtbarkeit; Stimmen und Auswertungen bleiben erhalten',async()=>{
  const f=fixture();
  assert.deepEqual(await f.api.getSettings(f.request(null)),{visible:true});
  assert.deepEqual(await f.api.getSettings(f.request('web')),{visible:true});
  for(const uid of [null,'web','test-editor'])await assert.rejects(f.api.setVisibility(f.request(uid,{visible:false})),{code:uid?'permission-denied':'unauthenticated'});
  const unverified=f.request('test-admin',{visible:false});unverified.auth.token.email_verified=false;
  await assert.rejects(f.api.setVisibility(unverified),{code:'permission-denied'});
  for(const data of [{visible:'false'},{},{visible:false,role:'admin'}])await assert.rejects(f.api.setVisibility(f.request('test-admin',data)),{code:'invalid-argument'});
  const song=(await f.api.getRecent(f.request('web'))).songs[0];await f.submit('web',song.id,4);
  assert.deepEqual(await f.api.setVisibility(f.request('test-admin',{visible:false})),{saved:true,visible:false});
  assert.deepEqual(await f.api.getSettings(f.request('app')),{visible:false});
  assert.equal((await f.api.getRecent(f.request('web'))).songs[0].stars,4);
  assert.equal((await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}))).totalVotes,1);
  f.failWrite();await assert.rejects(f.api.setVisibility(f.request('test-admin',{visible:true})));
  assert.deepEqual(await f.api.getSettings(f.request('web')),{visible:false});
});

test('Homepage und App schreiben in dieselbe Songauswertung; jede Nutzerkennung darf alle zehn Songs bewerten',async()=>{
  const f=fixture(),recent=await f.api.getRecent(f.request('web'));
  assert.equal(recent.songs.length,10);
  for(const song of recent.songs)await f.submit('web',song.id,5);
  await f.submit('app',recent.songs[0].id,3);
  await f.submit('web',recent.songs[0].id,1);
  const report=await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}));
  assert.equal(report.totalVotes,11);const row=report.rows.find(row=>row.id===recent.songs[0].id);
  assert.equal(row.votes,2);assert.equal(row.average,2);assert.deepEqual(row.counts,[1,0,1,0,0]);
  const own=await f.api.getRecent(f.request('web'));assert.equal(own.songs[0].stars,1);
  assert.equal((await f.api.getRecent(f.request('app'))).songs[0].stars,3);
  assert.equal(JSON.stringify(report).includes('owner'),false);
});
test('Wiederholungen sind atomar und setzen nachfolgende Sterne nicht zurück; fremde Eingabefelder sind gesperrt',async()=>{
  const f=fixture(),song=(await f.api.getRecent(f.request('web'))).songs[0],commandId=randomUUID();
  await f.submit('web',song.id,2,commandId);await f.submit('web',song.id,5);
  assert.equal((await f.submit('web',song.id,2,commandId)).replayed,true);
  assert.equal((await f.api.getRecent(f.request('web'))).songs[0].stars,5);
  await assert.rejects(f.submit('web',song.id,4,commandId),{code:'already-exists'});
  await assert.rejects(f.api.submit(f.request('web',{commandId:randomUUID(),month:'2026-11',songId:song.id,stars:3,uid:'fremd'})),{code:'invalid-argument'});
  const report=await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}));assert.equal(report.totalVotes,1);
});
test('Gleichzeitige Bewertungsänderungen zählen genau einmal; ungültige Werte und fremde Songs werden abgewiesen',async()=>{
  const f=fixture(),song=(await f.api.getRecent(f.request('web'))).songs[0];
  await Promise.all(Array.from({length:20},(_,i)=>f.submit('web',song.id,i%5+1)));
  const report=await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}));assert.equal(report.totalVotes,1);assert.equal(report.rows[0].average,5);
  for(const stars of [-1,6,'5',2.5])await assert.rejects(f.submit('web',song.id,stars),{code:'invalid-argument'});
  await assert.rejects(f.submit('web','f'.repeat(64),3),{code:'failed-precondition'});
});
test('Berliner Monatsabschluss läuft idempotent, friert vergangene Monate ein und eröffnet neue Bewertungen',async()=>{
  const f=fixture();f.now('2026-10-31T22:59:59Z');const song=(await f.api.getRecent(f.request('web'))).songs[0];await f.submit('web',song.id,5);
  f.now('2026-10-31T23:00:00Z');assert.deepEqual(await f.api.close(),{closed:1});assert.deepEqual(await f.api.close(),{closed:0});
  await assert.rejects(f.submit('web',song.id,1,randomUUID(),'2026-10'),{code:'failed-precondition'});
  assert.equal((await f.api.getRecent(f.request('web'))).songs[0].stars,0);await f.submit('web',song.id,1);
  const old=await f.api.monthlyReport(f.request('test-admin',{month:'2026-10'}));assert.equal(old.closed,true);assert.equal(old.rows[0].average,5);
  const current=await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}));assert.equal(current.rows[0].average,1);
  assert.deepEqual((await f.api.months(f.request('test-admin'))).months,['2026-11','2026-10']);
});
test('Fehlende Historie und fehlgeschlagene Transaktionen melden keinen Speichererfolg',async()=>{
  const f=fixture();f.failHistory();await assert.rejects(f.api.getRecent(f.request('web')),{code:'unavailable'});assert.equal(f.docs.size,0);
  const g=fixture(),song=(await g.api.getRecent(g.request('web'))).songs[0];g.failWrite();await assert.rejects(g.submit('web',song.id,5));assert.equal(g.docs.size,0);
});
test('Rate-Limit lässt viele verschiedene Songs zu, begrenzt Änderungen und zählt idempotente Wiederholungen nicht erneut',async()=>{
  const f=fixture(),song=(await f.api.getRecent(f.request('web'))).songs[0],command=randomUUID();
  await f.submit('web',song.id,5,command);
  for(let i=0;i<59;i++)await f.submit('web',song.id,i%5+1);
  await assert.rejects(f.submit('web',song.id,4),{code:'resource-exhausted'});
  assert.equal((await f.submit('web',song.id,5,command)).replayed,true);
  f.now('2026-11-10T12:01:01Z');await f.submit('web',song.id,2);
});

test('Rücknahme der letzten Stimme entfernt eigenes Votum und leeres Aggregat; erneutes Bewerten bleibt möglich',async()=>{
  const f=fixture(),song=(await f.api.getRecent(f.request('web'))).songs[0];
  await f.submit('web',song.id,5);
  assert.deepEqual(await f.submit('web',song.id,0),{saved:true,month:'2026-11',songId:song.id,stars:0,replayed:false});
  assert.equal((await f.api.getRecent(f.request('web'))).songs[0].stars,0);
  assert.equal([...f.docs.keys()].some(key=>key.includes('/votes/')||key.includes('/songs/')),false);
  assert.deepEqual((await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}))).rows,[]);
  await f.submit('web',song.id,0);
  assert.equal((await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}))).totalVotes,0);
  await f.submit('web',song.id,3);
  const report=await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}));
  assert.equal(report.totalVotes,1);assert.equal(report.rows[0].total,3);assert.deepEqual(report.rows[0].counts,[0,0,1,0,0]);
});

test('Rücknahme verändert nur die eigene Stimme, keine fremden Stimmen oder anderen Songs',async()=>{
  const f=fixture(),songs=(await f.api.getRecent(f.request('web'))).songs;
  await f.submit('web',songs[0].id,1);await f.submit('app',songs[0].id,5);await f.submit('web',songs[1].id,4);
  await f.submit('web',songs[0].id,0);await f.submit('fremd',songs[0].id,0);
  assert.equal((await f.api.getRecent(f.request('app'))).songs[0].stars,5);
  assert.equal((await f.api.getRecent(f.request('web'))).songs[1].stars,4);
  const report=await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'})),row=report.rows.find(row=>row.id===songs[0].id);
  assert.equal(report.totalVotes,2);assert.equal(row.votes,1);assert.equal(row.total,5);assert.equal(row.average,5);assert.deepEqual(row.counts,[0,0,0,0,1]);
  await assert.rejects(f.api.submit(f.request('web',{commandId:randomUUID(),month:'2026-11',songId:songs[0].id,stars:0,uid:'app'})),{code:'invalid-argument'});
  await assert.rejects(f.submit(null,songs[0].id,0),{code:'unauthenticated'});
});

test('Gleichzeitige und verspätete Rücknahmen sind idempotent und überschreiben keine spätere Wertung',async()=>{
  const f=fixture(),song=(await f.api.getRecent(f.request('web'))).songs[0],first=randomUUID(),remove=randomUUID();
  await f.submit('web',song.id,5,first);
  const results=await Promise.all([f.submit('web',song.id,0,remove),f.submit('web',song.id,0,remove)]);
  assert.deepEqual(results.map(value=>value.replayed),[false,true]);
  assert.equal((await f.submit('web',song.id,5,first)).replayed,true);
  assert.equal((await f.api.getRecent(f.request('web'))).songs[0].stars,0);
  await f.submit('web',song.id,4);
  assert.equal((await f.submit('web',song.id,0,remove)).replayed,true);
  assert.equal((await f.api.getRecent(f.request('web'))).songs[0].stars,4);
  await assert.rejects(f.submit('web',song.id,1,remove),{code:'already-exists'});
  // Dieselbe UUID einer anderen UID ist ein eigener Auftrag und löscht nicht die Webstimme.
  assert.equal((await f.submit('app',song.id,0,remove)).replayed,false);
  assert.equal((await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}))).rows[0].average,4);
});

test('Rücknahme wahrt Quellenauswahl, geschlossene Monate und Berliner Monatswechsel',async()=>{
  const f=fixture(),song=(await f.api.getRecent(f.request('web'))).songs[0];await f.submit('web',song.id,5);
  f.shiftHistory();await assert.rejects(f.submit('web',song.id,0),{code:'failed-precondition'});
  assert.equal((await f.api.monthlyReport(f.request('test-admin',{month:'2026-11'}))).totalVotes,1);
  const g=fixture(),other=(await g.api.getRecent(g.request('web'))).songs[0];await g.submit('web',other.id,2);
  g.docs.get('listenerChartMonths/2026-11').state='closed';
  await assert.rejects(g.submit('web',other.id,0),{code:'failed-precondition'});
  assert.equal((await g.api.getRecent(g.request('web'))).songs[0].stars,2);
  const h=fixture();h.now('2026-10-31T22:59:59Z');const old=(await h.api.getRecent(h.request('web'))).songs[0];await h.submit('web',old.id,5);
  h.now('2026-10-31T23:00:00Z');await assert.rejects(h.submit('web',old.id,0,randomUUID(),'2026-10'),{code:'failed-precondition'});
  assert.equal((await h.api.monthlyReport(h.request('test-admin',{month:'2026-10'}))).rows[0].total,5);
  await h.submit('web',old.id,0);
  assert.equal((await h.api.getRecent(h.request('web'))).songs[0].stars,0);
  assert.equal((await h.api.monthlyReport(h.request('test-admin',{month:'2026-10'}))).totalVotes,1);
});

test('Fehlgeschlagene oder widersprüchliche Rücknahmen löschen keine Teilstände',async()=>{
  const f=fixture(),song=(await f.api.getRecent(f.request('web'))).songs[0];await f.submit('web',song.id,5);
  const before=[...f.docs];f.failWrite();await assert.rejects(f.submit('web',song.id,0));assert.deepEqual([...f.docs],before);
  const g=fixture(),other=(await g.api.getRecent(g.request('web'))).songs[0];await g.submit('web',other.id,1);
  const row=g.docs.get(`listenerChartMonths/2026-11/songs/${other.id}`);row.counts=[0,0,0,0,1];row.total=5;
  const saved=[...g.docs];await assert.rejects(g.submit('web',other.id,0),{code:'failed-precondition'});assert.deepEqual([...g.docs],saved);
});

test('Neue Rücknahmen zählen zum Rate-Limit, ihre identischen Wiederholungen nicht',async()=>{
  const f=fixture(),song=(await f.api.getRecent(f.request('web'))).songs[0],command=randomUUID();
  await f.submit('web',song.id,0,command);for(let i=0;i<59;i++)await f.submit('web',song.id,i%2?0:3);
  await assert.rejects(f.submit('web',song.id,0),{code:'resource-exhausted'});
  assert.equal((await f.submit('web',song.id,0,command)).replayed,true);
});

test('Öffentliche Songlisten benötigen keine Kennung und verraten keine fremden Stimmen',async()=>{
  const f=fixture(), publicSongs=await f.api.getRecent(f.request(null));
  assert.equal(f.reads,0); assert.equal(f.docs.size,0); assert.equal(publicSongs.songs.length,10);
  await f.submit('gast',publicSongs.songs[0].id,4);
  const reads=f.reads; const result=await f.api.getRecent(f.request(null));
  assert.ok(result.songs.every(song=>song.stars===0)); assert.equal(f.reads,reads);
  assert.equal((await f.api.getRecent(f.request('gast'))).songs[0].stars,4);
});
