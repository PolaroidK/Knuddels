// Verbindungseinstellungen über den Verwaltungsreiter (/mw admin) prüfen.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHarness,persistence}=require('../../hilfen/knuddels.cjs');
const key='mischwerk.android.private.v1',sync='s'.repeat(64),relay='r'.repeat(64);
function fixture(initial){
 const h=createHarness(persistence(initial?{[key]:initial}:{})),owner=h.user(1,'Otterchen','owner');
 const session=openConnection(h,owner);
 assert.ok(session,'Verwaltung mit Verbindungsreiter geöffnet');
 return {h,owner,session,call(type,data={},person=owner,from=session){return h.event(person,from,'mw:androidSettings.'+type,data);},save(data={}){return this.call('save',{revision:0,requestId:'save-1',syncSecret:sync,relaySecret:'',...data});}};
}
function last(events){return events.at(-1)?.data;}
function openConnection(h,user){
 h.app.chatCommands.mw(user,'admin');const team=user.sessions.find(s=>s.content.htmlFile.pageData.view==='team');
 if(team)h.event(user,team,'mw:androidSettings.status',{});return team;
}
test('Verbindung ist nur für anwesende Konsolenberechtigte verfügbar',()=>{
 const h=createHarness();for(const [i,role] of ['listener','moderator','manager','developer'].entries()){
  const p=h.user(10+i,role,role);assert.equal(openConnection(h,p),undefined);
 }
 const owner=h.user(1,'Otterchen','owner');owner.online=false;assert.equal(openConnection(h,owner),undefined);
 const polaroid=h.user(4,'Polaroid');const team=openConnection(h,polaroid);assert.ok(team);assert.equal(team.events.at(-1).data.ok,true);
});
test('Private Ansicht und Status enthalten nur öffentliche Zieladresse, Revision und Vorhandenseinsflags',()=>{
 const f=fixture({enabled:false,syncSecret:sync,relaySecret:relay,revision:4});
 const data=f.session.content.htmlFile.pageData;
 assert.equal(data.view,'team');assert.equal(f.session.content.viewMode,'Overlay');
 assert.doesNotMatch(JSON.stringify(data),new RegExp(sync+'|'+relay));
 const status=last(f.call('status'));assert.equal(status.ok,true);assert.equal(status.state.revision,4);
 assert.equal(status.state.hasSyncSecret,true);assert.equal(status.state.hasRelaySecret,true);
 assert.doesNotMatch(JSON.stringify(status),new RegExp(sync+'|'+relay));
});
test('Fremde, veraltete und normale Radio-Sitzungen dürfen keine Schlüssel setzen',()=>{
 const f=fixture(),other=f.h.user(2,'Andere','owner'),data={revision:0,requestId:'save-1',syncSecret:sync,relaySecret:''};
 f.h.open(f.owner);const radio=f.owner.sessions.find(s=>s.content.viewMode==='Headerbar');
 f.call('save',data,other,f.session);f.call('save',data,f.owner,radio);assert.equal(f.h.store.data[key],undefined);
 f.session.nativeClose(false);f.call('save',data);assert.equal(f.h.store.data[key],undefined);
});
test('Speicherfehler zeigen keine Secrets oder internen Details',()=>{
 const f=fixture();f.h.store.setObject=()=>{throw Error(sync+' private details');};
 const result=last(f.save());assert.equal(result.ok,false);assert.doesNotMatch(JSON.stringify(result),new RegExp(sync+'|private details'));
 assert.doesNotMatch(JSON.stringify(f.h.logs),new RegExp(sync+'|private details'));
});
