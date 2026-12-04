const {test}=require('node:test');const assert=require('node:assert/strict');
test('Während eines Abrufs eintreffende Signale werden nachgeholt; verspätete Antworten rollen nicht zurück',async()=>{
  const {revisionLoader}=await import('../../../firebase/hosting/preview/content-refresh.mjs');
  let release,reads=0;const applied=[];
  const first=new Promise(resolve=>{release=resolve;});
  const refresh=revisionLoader({load:async()=>++reads===1?first:{revision:3},apply:(_,value)=>applied.push(value.revision)});
  const pending=refresh('team',1);refresh('team',3);release({revision:1});await pending;
  assert.deepEqual(applied,[1,3]);assert.equal(reads,2);
  let data={revision:4};const stable=[];
  const again=revisionLoader({load:async()=>data,apply:(_,value)=>stable.push(value.revision)});
  await again('start',4);data={revision:2};await again('start',4);assert.deepEqual(stable,[4]);
  data=null;await assert.rejects(again('start'));assert.deepEqual(stable,[4]);data={revision:5};await again('start',5);assert.deepEqual(stable,[4,5]);
});
