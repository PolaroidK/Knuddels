const {test}=require('node:test');
const assert=require('node:assert/strict');
const {planRelease}=require('./publish-radio-release.cjs');
const context={version:'1.0',commit:'a'.repeat(40),assets:{'Radio-MischWerk_1.0_APP.apk':'sha256:neu-app','Radio-MischWerk_1.0_WATCH.apk':'sha256:neu-watch'}};
test('Ein fremder oder abweichender Release wird nicht überschrieben',()=>{
  const previous={target_commitish:'main',assets:[]};
  assert.throws(()=>planRelease(previous,context),/bleibt geschützt/);
});
test('Bereits veröffentlichte eigene Bytes werden nur am selben Commit wiedererkannt',()=>{
  const release={target_commitish:context.commit,assets:Object.entries(context.assets).map(([name,digest])=>({name,digest}))};
  assert.equal(planRelease(release,context),'unchanged');
  assert.throws(()=>planRelease({...release,target_commitish:'b'.repeat(40)},context),/bleibt geschützt/);
  assert.throws(()=>planRelease({...release,assets:[release.assets[0],release.assets[0]]},context),/bleibt geschützt/);
});
test('Ein wirklich neuer Release wird regulär angelegt',()=>assert.equal(planRelease(null,context),'create'));
