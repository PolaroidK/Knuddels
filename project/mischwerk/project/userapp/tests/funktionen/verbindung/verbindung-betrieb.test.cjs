// Aktivieren und Ausschalten über den Verwaltungsreiter (/mw admin) prüfen.
const test=require('node:test'),assert=require('node:assert/strict');
const {createHarness,persistence}=require('../../hilfen/knuddels.cjs');
const key='mischwerk.android.private.v1',url='https://radio-mischwerk.web.app/api/publishKnuddelsState';
const initial=()=>({enabled:false,runtimeVerified:false,syncSecret:'s'.repeat(64),syncUrl:url,revision:0});
function fixture(options={}){
 const calls=[],store=persistence({[key]:{...initial(),...options.settings},...options.store});let hookCalls=0;
 const h=createHarness(store,{serverMethods:{getExternalServerAccess:()=>({canAccessURL:()=>options.allowed!==false,postURL:(target,p)=>calls.push({target,p})}),getWebHookAccess(){hookCalls++;throw Error('No WebHook permission');},...options.serverMethods}});
 const owner=h.user(1,'Otterchen','owner');h.app.chatCommands.mw(owner,'admin');
 const session=owner.sessions.find(s=>s.content.htmlFile.pageData.view==='team');h.event(owner,session,'mw:androidSettings.status',{});let seq=0;
 return {h,store,owner,session,calls,get hookCalls(){return hookCalls;},call(action,change={},user=owner,from=session){h.event(user,from,'mw:androidSettings.'+action,{revision:store.data[key].revision,requestId:'operation-'+(++seq),...change});return session.events.at(-1)?.data;},status(){h.event(owner,session,'mw:androidSettings.status',{});return session.events.at(-1)?.data;},complete(index=0,status=200,wishes=[]){const c=calls[index];c.p[status===200?'onSuccess':'onFailure'](JSON.stringify({contractVersion:2,accepted:status===200,serverTime:h.now(),station:{contractVersion:2,authority:'studio',protocolEpoch:'synthetic',revision:0,broadcastState:'unknown',onAir:false,wishboxOpen:false,moderatorNick:null,topic:null,updatedAt:0,validUntil:0},wishReceipts:[],ownWishStatuses:[],deletionReceipts:[],broadcastEvents:[],eventCursor:'initial',nickAccessPage:{snapshotId:'s',revision:'a'.repeat(64),snapshotAt:h.now(),validUntil:h.now()+45000,items:[],nextCursor:null,complete:true}}),{getResponseCode:()=>status,getURLString:()=>url});}};
}
test('Aktivierung bleibt idempotent; Ausschalten beendet genau den vorhandenen Heartbeat',()=>{
 const f=fixture();assert.equal(f.call('activate').ok,true);f.complete();assert.equal(f.call('activate').ok,true);assert.equal(f.calls.length,1);assert.equal(f.store.data[key].revision,1);
 f.h.advance(20000);assert.equal(f.calls.length,2);f.complete(1);assert.notEqual(JSON.parse(f.calls[1].p.data.payload).requestId,JSON.parse(f.calls[0].p.data.payload).requestId);
 assert.equal(f.call('deactivate').ok,true);assert.equal(f.store.data[key].enabled,false);assert.equal(f.store.data[key].runtimeVerified,false);f.h.advance(60000);assert.equal(f.calls.length,2);
});
test('Speicher- und Startfehler rollen Freigabe zurück und geben keine privaten Details aus',()=>{
 const f=fixture();f.store.setObject=()=>{throw Error(initial().syncSecret+' private-storage');};assert.equal(f.call('activate').ok,false);assert.equal(f.calls.length,0);assert.doesNotMatch(JSON.stringify(f.session.events),/ssssssss|private-storage/);
 const g=fixture();g.h.runtime.startAndroidRelay=()=>false;assert.equal(g.call('activate').ok,false);assert.equal(g.store.data[key].enabled,false);assert.equal(g.store.data[key].runtimeVerified,false);assert.equal(g.calls.length,0);
});
