// Zentrale Anbindung: Budget, ein physischer POST, signierte Felder ohne private Daten.
const test=require('node:test');const assert=require('node:assert/strict');
const crypto=require('node:crypto');const {setup}=require('../../hilfen/zentrale.fixture.cjs');
function last(events,type){return events.findLast(row=>row.type===type)?.data;}
test('Wunschspitzen bleiben über zwanzig Minuten unter 60 Abgleichen je rollenden zehn Minuten',()=>{
 const f=setup(),h=f.h,times=[];let completed=0;
 for(let step=0;step<1200;step++){
  while(completed<f.posts.length){times.push(h.now());f.finish(f.posts[completed++]);}
  for(let burst=0;burst<5;burst++)h.runtime.changed('wishes');
  h.advance(1000);
 }
 assert.ok(times.length>=115,'Reguläre Aktualisierung läuft dauerhaft weiter');
 for(let i=0;i<times.length;i++){
  assert.ok(times.filter(at=>at>times[i]-600000&&at<=times[i]).length<=60,'Höchstens 60 tatsächliche Posts im Zeitfenster');
  if(i)assert.ok(times[i]-times[i-1]>=10000,'Dringlichkeit umgeht den Mindestabstand nicht');
 }
});
test('Ausbleibender nativer Callback bleibt ein einzelner physischer POST und meldet die anschließende Blockade',()=>{
 const f=setup();for(let step=0;step<18;step++)f.h.advance(10000);
 assert.equal(f.posts.length,1,'Logischer Timeout darf keinen physisch offenen Aufruf freigeben');
 assert.equal(f.h.runtime.androidRelayHealthy(),false);
 assert.equal(f.h.runtime.receivedShow().active,false);
 assert.equal(f.h.runtime.androidLastFailure().stage,'busy','Blockierter Transport ersetzt den alten Timeoutbefund');
});
test('Antwortadresse, Größenlimit und gespeicherte Altwerte sind getrennte Gegenfälle',()=>{
 for(const [kind,expected] of [['url','response_url'],['size','response_size']]){
  const f=setup(),post=f.posts[0];post.args.onSuccess(kind==='size'?'x'.repeat(32769):JSON.stringify(f.response()),{getResponseCode:()=>200,getURLString:()=>kind==='url'?post.url+'?abweichend':post.url});
  assert.equal(f.h.runtime.androidLastFailure().stage,expected);assert.equal(f.h.runtime.androidLastFailure().httpStatus,200);assert.equal(f.h.logs.filter(row=>row.level==='warn').length,1);
 }
 const {persistence}=require('../../hilfen/knuddels.cjs'),f=setup({store:persistence({'mischwerk.state.v1':{version:1,revision:0,requests:[],nextId:1,moderator:{userId:7,nick:'Alter DJ'},topic:'Altes Thema',requestsEnabled:true,nativeDisplay:{teamSignsEnabled:false}}})});
 require('../../hilfen/wuensche.fixture.cjs').seed(f.h,[{text:'Unverändertes Original'}]);f.finish();
 assert.equal(f.h.runtime.receivedShow().nick,'DJ-Test');assert.equal(f.h.runtime.displaySettings().teamSignsEnabled,false);
 assert.equal(f.h.runtime.displaySettings().microphoneEnabled,true);assert.equal(f.h.runtime.displaySettings().headphonesEnabled,true);
 assert.equal(f.h.runtime.loadWishes().items[0].text,'Unverändertes Original');assert.equal(f.h.logs.filter(row=>row.level==='warn').length,0);
});
test('V2 nutzt vier Strings, bekannte URL und unveränderte HMAC-v1-Hülle; keine privaten Studiofelder',()=>{
 const f=setup();assert.equal(f.posts.length,1);const p=f.posts[0],d=p.args.data;
 assert.deepEqual(Object.keys(d).sort(),['nonce','payload','sig','ts']);assert.ok(Object.values(d).every(v=>typeof v==='string'));
 assert.equal(d.sig,crypto.createHmac('sha256',f.secret).update('v1.'+d.ts+'.'+d.nonce+'.'+d.payload).digest('hex'));
 assert.equal(p.body.contractVersion,2);assert.ok(!('station'in p.body));assert.doesNotMatch(d.payload,/authorityEpoch|sessionId|uid|studioWishControl/);
 f.finish();assert.equal(f.h.runtime.receivedShow().active,true);
});
test('Nur zentrale Sendung öffnet Wünsche; alle Rollen einschließlich Inhaber ohne Moderationstaste oder Altmutation',()=>{
 const f=setup(),h=f.h,u=h.user(2,'Otterchen','owner'),s=h.open(u);let state=h.state(u,s);assert.equal(state.requestsEnabled,false);
 f.finish();state=h.state(u,s);assert.equal(state.requestsEnabled,true);assert.equal(state.topic,'Abendmusik');assert.equal('canModerate' in state.user,false);
 const before=JSON.stringify(h.store.data);
 for(const type of ['mw:onAir','mw:offAir','mw:setTopic','mw:setRequests','mw:handover.accept','mw:openStudio','mw:addRadioModerator','mw:removeRadioModerator','mw:queue.read','mw:ackRequest','mw:setWishStage','mw:resolveRequest','mw:pin.login']){
  assert.equal(last(h.event(u,s,type,{requestId:'old',enabled:true,topic:'Falsch'}),'mw:result').ok,false,type);
  assert.equal(JSON.stringify(h.store.data),before,type);
 }
 assert.equal(h.app.chatCommands.lauftext,undefined);assert.equal(h.app.chatCommands.settopic instanceof Function,false); // Funktion stammt aus VM.
});
test('Fremde Statuskennung und alte HTTP-Generation verändern keine eigenen Quittungen',()=>{
 const f=setup();f.finish(undefined,{ownWishStatuses:[{submissionId:'knuddels:foreign',state:'playing',position:1,wishRevision:1}]});
 assert.equal(f.h.runtime.nativeRelayState().entries.length,0);assert.equal(f.h.runtime.receivedShow().active,false);
 const old=f.posts[0];f.h.runtime.stopAndroidRelay();f.finish(old);assert.equal(f.h.runtime.receivedShow().active,false);
});
