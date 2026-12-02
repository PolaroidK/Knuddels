// Lauftext: Rechte und Speichern über die Verwaltung.
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../hilfen/zentrale.fixture.cjs');
function admin(){const f=setup(),h=f.h,u=h.user(2,'Otterchen','owner');h.app.chatCommands.mw(u,'admin');const s=u.sessions.find(s=>s.activeView==='team');return {...f,h,u,s};}
function save(f,extra={}){const data={view:'team',viewRevision:1,requestId:'ticker-save',expectedTickerRevision:0,text:'Information äöü',enabled:true,speed:48,direction:'left',...extra};return f.h.event(f.u,f.s,'mw:setTicker',data).find(e=>e.type==='mw:result').data;}
test('Nur aktuelle echte Inhabersitzung bearbeitet Lauftext; Chatbefehl und alte Studioverträge entfallen',()=>{
 const f=admin();assert.equal(f.h.app.chatCommands.lauftext,undefined);assert.equal(save(f).ok,true);assert.equal(f.h.runtime.tickerState().text,'Information äöü');
 for(const role of ['listener','moderator','manager','developer']){const u=f.h.user(10+role.length,role,role),s=f.h.open(u);assert.equal(f.h.event(u,s,'mw:setTicker',{view:'team',viewRevision:1}).find(e=>e.type==='mw:result').data.ok,false);}
});
test('Tempo, Aus und gespeicherter Text bleiben nach Neustart konsistent; Speicherfehler ist kein Erfolg',()=>{
 const f=admin();assert.equal(save(f,{speed:72}).ok,true);const write=f.store.setObject;f.store.setObject=()=>{throw Error('private');};
 assert.equal(save(f,{requestId:'off',expectedTickerRevision:1,enabled:false,speed:72}).ok,false);assert.equal(f.h.runtime.tickerState().enabled,true);f.store.setObject=write;
 assert.equal(save(f,{requestId:'off',expectedTickerRevision:1,enabled:false,speed:72}).ok,true);const again=setup({store:f.store});assert.equal(again.h.runtime.tickerState().enabled,false);assert.equal(again.h.runtime.tickerState().speed,72);assert.equal(again.h.runtime.tickerState().text,'Information äöü');
});
