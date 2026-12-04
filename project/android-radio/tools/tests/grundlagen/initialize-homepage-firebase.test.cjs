const {test}=require('node:test');
const assert=require('node:assert/strict');
const {makePlan,encode,decode}=require('../../initialize-homepage-firebase.cjs');
const {createHomepagePreviewSnapshot}=require('../../export-android-preview.cjs');
test('Startstand nutzt die vorhandene Vorlage, bleibt auf öffentliche Daten begrenzt und ist wiederholbar',async()=>{
  const snapshot=await createHomepagePreviewSnapshot(),existing=new Map();
  const plan=makePlan(snapshot,existing);
  assert.equal(plan.summary.profiles,2);assert.equal(plan.summary.weeks.length,3);
  for(const write of plan.writes){
    assert.match(write.update.name,/\/documents\/(editorialTeam\/current|publicSchedules\/[^/]+|scheduleEntryIds\/[^/]+)$/);
    assert.deepEqual(write.currentDocument,{exists:false});
    existing.set(write.update.name.split('/documents/')[1],{data:decode({mapValue:{fields:write.update.fields}}),updateTime:'test-time'});
  }
  assert.equal(makePlan(snapshot,existing).writes.length,0);
});
test('Fremde Profile bleiben erhalten; Team-Nicks und alte Planfelder werden mit Vorbedingungen geschützt',async()=>{
  const snapshot=await createHomepagePreviewSnapshot(),existing=new Map();
  existing.set('editorialTeam/current',{data:{revision:8,moderators:[{nick:'Beispielnick'}],profileRevision:0},updateTime:'team-time'});
  existing.set(`publicSchedules/${snapshot.weeks[0].week}`,{data:{currentPages:['alte-projektion'],currentRevision:12},updateTime:'plan-time'});
  const writes=makePlan(snapshot,existing).writes;
  const team=writes.find(w=>w.update.name.endsWith('editorialTeam/current'));
  assert.equal(team.update.fields.moderators,undefined);assert.equal(team.update.fields.revision,undefined);
  assert.deepEqual(team.currentDocument,{updateTime:'team-time'});
  const plan=writes.find(w=>w.currentDocument.updateTime==='plan-time');
  assert.equal(plan.updateMask.fieldPaths.includes('currentPages'),false);
  existing.get('editorialTeam/current').data.profiles=[{id:'real',nick:'Bereits gepflegt'}];
  assert.throws(()=>makePlan(snapshot,existing),/nicht überschrieben/);
});
test('Firestore-Werte bleiben beim Hin- und Rückweg erhalten',()=>{
  const data={value:1,ready:true,name:'Überprüfung',list:[null,{kind:'autodj'}]};assert.deepEqual(decode(encode(data)),data);
});
