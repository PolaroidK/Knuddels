const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {fixture}=require('../../../../test-support/relay-fixture.cjs');
const c=require('../../../content-contract');
const admin={uid:'test-admin',token:{email_verified:true}};
const payload=(pageId='start',overrides={})=>({commandId:randomUUID(),pageId,expectedRevision:0,content:{schemaVersion:1,...c.DEFAULT_PAGES[pageId]},...overrides});
const call=(f,data,auth=admin)=>f.handlers.savePageContent({auth,data});
test('Nur der bestätigte Admin darf Seitentexte schreiben; Clientrollen vergeben keine Rechte',async()=>{
  for(const auth of [null,{uid:'test-scheduleEditor',token:{email_verified:true,role:'admin'}},{uid:'fremd',token:{email_verified:true}},{uid:'test-admin',token:{email_verified:false}}]){
    const f=fixture();await assert.rejects(call(f,payload(),auth),error=>['unauthenticated','permission-denied'].includes(error.code));assert.equal(f.reads,0);assert.equal(f.writes.length,0);
  }
});
test('Speichern bestätigt Inhalt, Revision und öffentliches Signal atomar; Idempotenz erhält neuere Änderungen',async()=>{
  const f=fixture(),first=payload();
  const saved=await call(f,first);assert.equal(saved.revision,1);
  assert.equal(f.docs.get('publicContent/revisions').pages.start,1);
  assert.equal(f.docs.get('editorialContent/start').revision,1);
  await call(f,payload('start',{expectedRevision:1,content:{...first.content,heading:'Ein neuer Titel'}}));
  assert.equal((await call(f,first)).replayed,true);assert.equal(f.docs.get('editorialContent/start').heading,'Ein neuer Titel');
  assert.equal(f.docs.get('publicContent/revisions').pages.start,2);
  await assert.rejects(call(f,{...first,content:{...first.content,heading:'Anders'}}),{code:'already-exists'});
  const before=JSON.stringify([...f.docs]);await assert.rejects(call(f,payload()),{code:'aborted'});assert.equal(JSON.stringify([...f.docs]),before);
});
test('Seiten und Team behalten ihre unabhängigen Revisionen; keine privaten Daten in öffentlichen Projektionen',async()=>{
  const f=fixture([['publicContent/revisions',{schemaVersion:1,pages:{team:7},team:3}]]);
  await call(f,payload());const signal=f.docs.get('publicContent/revisions');assert.equal(signal.team,3);assert.equal(signal.pages.team,7);assert.equal(signal.pages.start,1);
  const value=c.publicPage('start',{...f.docs.get('editorialContent/start'),uid:'privat',commandId:'privat'});
  assert.equal('uid'in value,false);assert.equal('commandId'in value,false);assert.equal('updatedAt'in value,false);
  assert.equal(c.publicPage('start',null).welcomeContent.blocks.length,0);
});
test('Formatierung und Längen werden gemeinsam validiert; HTML-Strukturen und verschachtelte Listen sind ungültig',async()=>{
  const formatted={version:1,blocks:[{type:'paragraph',runs:[{text:'Hallo',strong:true,em:true}]},{type:'bulletList',items:[{runs:[{text:'Pop'}]}]},{type:'orderedList',items:[{runs:[{text:'Rock'}]}]}]};
  assert.equal(c.richPlain(c.richText(formatted,300)),'Hallo\nPop\nRock');
  for(const value of [{version:2,blocks:[]},{version:1,blocks:[{type:'html',html:'<script>…</script>'}]},{version:1,blocks:[{type:'bulletList',items:[{runs:[],items:[]}]}]},{version:1,blocks:[{type:'paragraph',runs:[{text:'x',style:'color:red'}]}]}])assert.throws(()=>c.richText(value,6000));
  assert.throws(()=>c.richText(c.fromPlain('x'.repeat(301)),300));
  assert.equal(c.richPlain(c.richText(c.fromPlain('\n'.repeat(1200)),1200)).length,1200);
  assert.equal(c.pageContent('team',{schemaVersion:1,heading:'Unser Team',intro:'Musik\nverbindet.'}).intro,'Musik\nverbindet.');
  const f=fixture();for(const content of [{...c.DEFAULT_PAGES.start,schemaVersion:1,heading:'x'.repeat(161)},{...c.DEFAULT_PAGES.start,schemaVersion:1,intro:'x'.repeat(501)},{...c.DEFAULT_PAGES.start,schemaVersion:1,welcomeContent:c.fromPlain('x'.repeat(6001))}])await assert.rejects(call(f,payload('start',{content})),{code:'invalid-argument'});
  assert.equal(f.writes.length,0);
});

test('Bestehende Nickänderungen ändern das Team-Revisionssignal genau einmal',async()=>{
  const f=fixture();f.docs.set('knuddelsRevisions/team',{revision:0,observedAt:f.Timestamp.now()});
  const data={commandId:randomUUID(),operation:'add',expectedRevision:0,nick:'Beispielmoderation'};
  const request={auth:admin,data};await f.handlers.submitModeratorChange(request);
  assert.equal(f.docs.get('publicContent/revisions').team,1);assert.equal(f.docs.get('editorialTeam/current').contentRevision,1);
  await f.handlers.submitModeratorChange(request);assert.equal(f.docs.get('publicContent/revisions').team,1);
});
test('Formatierte Profile leiten Klartext ab; alte Clients erhalten unveränderte Formatierung oder ersetzen sie bei Textänderung',async()=>{
  const f=fixture();const aboutContent={version:1,blocks:[{type:'paragraph',runs:[{text:' Hallo ',strong:true}]}]};
  const profile={id:'example',nick:'Beispiel',functions:['Moderator'],gender:'female',about:'',music:'Rock',photo:'',aboutContent};
  const submit=(profile,revision)=>f.handlers.submitModeratorChange({auth:admin,data:{commandId:randomUUID(),operation:'saveProfile',expectedRevision:revision,profile}});
  await submit(profile,0);let current=f.docs.get('editorialTeam/current');assert.equal(current.profiles[0].about,' Hallo ');assert.equal(current.contentRevision,1);assert.equal(f.docs.get('publicContent/revisions').team,1);
  const oldClient={...profile,about:' Hallo '};delete oldClient.aboutContent;
  await submit(oldClient,1);current=f.docs.get('editorialTeam/current');assert.equal(current.profiles[0].aboutContent.blocks[0].runs[0].strong,true);
  await submit({...oldClient,about:'Ein neuer Text'},2);current=f.docs.get('editorialTeam/current');assert.equal(current.profiles[0].aboutContent.blocks[0].runs[0].strong,undefined);assert.equal(current.contentRevision,3);
  await assert.rejects(submit({...profile,aboutContent:c.fromPlain('x'.repeat(1201))},3),{code:'invalid-argument'});assert.equal(f.docs.get('publicContent/revisions').team,3);
});
