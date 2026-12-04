"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const { randomUUID } = require("node:crypto");
const { createFirebaseRequest } = require("../../../src/firebase-request");
const { createFirebaseStudioClient } = require("../../../src/firebase-studio-client");
const { registerStudioWishIpc } = require("../../../src/studio-wish-ipc");
const { createStudioWishActions } = require("../../../src/studio-wish-actions");
const { createWishQueue } = require("../../../src/wish-queue");
const { createBroadcastControl } = require("../../../src/broadcast-control");
const { registerBroadcastIpc } = require("../../../src/broadcast-ipc");
const { createWishController } = require("../../../src/live-studio-wishes");
const tick = () => new Promise(resolve => setImmediate(resolve));
test("Fünfsekündlicher Revisionsabgleich lädt 260 unveränderte Wünsche nicht erneut und zeigt Änderungen im nächsten Takt",async()=>{
  let time=0,revision=1,pages=0,statuses=0,nextTimer=0;
  const timers=new Map(),identity={},seen=[];
  const items=Array.from({length:260},(_,i)=>({submissionId:"wish-"+i,text:"Ätherklänge "+i,displayName:null,origin:"web",state:"queued",wishRevision:1,arrivalSequence:i+1,position:i+1}));
  const client=createFirebaseStudioClient({projectId:"demo-timing",getIdToken:async()=>"synthetic",getSessionIdentity:()=>identity,
    requestJson:async(_url,{body})=>{
      assert.equal(body.operation,"queuePage");const token=revision.toString(16).padStart(64,"0");
      if(body.cursor===null)statuses++;
      if(body.knownQueueToken===token)return {contractVersion:2,serverTime:time,queueRevision:revision,queueToken:token,unchanged:true,items:[],nextCursor:null,complete:true};
      pages++;const offset=Number(body.cursor||0),end=Math.min(offset+50,items.length);
      return {contractVersion:2,serverTime:time,queueRevision:revision,queueToken:token,unchanged:false,items:items.slice(offset,end),nextCursor:end===items.length?null:String(end),complete:end===items.length};
    }});
  const controller=createWishController({load:()=>client.loadWishQueueV2(),
    onChange:s=>seen.push({at:time,wishes:s.wishes}),schedule:(callback,delay)=>{timers.set(++nextTimer,{callback,at:time+delay});return nextTimer;},cancel:id=>timers.delete(id)});
  async function advance(end){for(;;){const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>end)break;time=next[1].at;timers.delete(next[0]);next[1].callback();await tick();}time=end;}
  controller.setIdentity("synthetic");await tick();assert.equal(pages,6);
  await advance(60000);assert.equal(pages,6);assert.equal(statuses,13,'nur kleiner Status, keine erneuten Queue-Seiten');
  for(const origin of ["web","android","knuddels"]){
    await advance(time+125);const committed=time;revision++;
    items.push({...items[0],submissionId:origin,origin,arrivalSequence:items.length+1,position:items.length+1});
    await advance(Math.ceil(time/5000)*5000);assert.ok(seen.at(-1).wishes.some(w=>w.submissionId===origin));
    assert.ok(seen.at(-1).at-committed<=5000,'synthetische Änderung bis zum nächsten Takt sichtbar');
  }
  assert.equal(pages,24,'nur vier vollständige Revisionen laden je sechs Seiten');controller.dispose();
});

test("Parallele Aktualisierungen überlappen nicht und ein Kontowechsel verwirft alte private Daten",async()=>{
  let release,calls=0,active=0,max=0;const states=[];
  const controller=createWishController({load:async()=>{calls++;max=Math.max(max,++active);try{if(calls===1)await new Promise(resolve=>release=resolve);return [{submissionId:"request-"+calls}];}finally{active--; }},
    onChange:s=>states.push(s),schedule:()=>0,cancel:()=>{}});
  controller.setIdentity("first");const a=controller.refresh(),b=controller.refresh();controller.setIdentity("second");release();await Promise.all([a,b]);await tick();
  assert.equal(max,1);assert.equal(calls,2);assert.ok(states.filter(s=>s.status==="current").every(s=>s.wishes[0].submissionId==="request-2"));controller.dispose();
});
function fixture() {
  const f = { confirmed:false, mode:"legacy", requests:[], saved:{}, receipt:null, available:true };
  const identity={uid:"synthetic-dj"};
  const requestJson=createFirebaseRequest(async(url,options)=>{
    const body=JSON.parse(options.body);f.requests.push({endpoint:url.split("/").at(-1),body});
    const reply=(status,value)=>({ok:status===200,status,json:async()=>value});
    if(url.endsWith("studioBroadcastAction"))return reply(404,{});
    // Gegenprobe des belegten älteren Vertrags: nur operation/requestIds zulässig.
    if(f.mode==="legacy"&&Object.keys(body).some(key=>!["operation","requestIds"].includes(key)))
      return reply(400,{error:{code:"invalid_request"}});
    if(f.mode==="forbidden")return reply(403,{error:{code:"permission_denied"}});
    if(f.mode==="wrong-success")return reply(200,{available:false,commands:[]});
    if(body.operation==="status")return reply(200,{contractVersion:2,serverTime:Date.now(),available:f.available,
      commands:f.receipt&&body.requestIds.includes(f.receipt.requestId)?[f.receipt]:[],queueRevision:1});
    if(body.operation==="queuePage")return reply(200,{contractVersion:2,serverTime:Date.now(),queueRevision:1,queueToken:"a".repeat(64),unchanged:false,complete:true,nextCursor:null,
      items:[{submissionId:"synthetic-wish",text:"Ätherklänge",displayName:null,origin:"web",state:"queued",received:true,wishRevision:1,arrivalSequence:1,position:1}]});
    throw Error("Unerwartete Mutation im Lesetest");
  });
  const client={...createFirebaseStudioClient({projectId:"demo-test",requestJson,getIdToken:async()=>"synthetic",getSessionIdentity:()=>identity}),getIdentity:()=>identity};
  const handlers=new Map();
  registerStudioWishIpc({ipcMain:{handle:(name,handler)=>handlers.set(name,handler)},getClient:async()=>client,
    getControl:()=>({view:()=>({confirmed:f.confirmed,wishboxOpen:f.open!==false}),wishBinding:async()=>{throw Error("Keine neue Bindung im Lesetest");}}),
    getStore:()=>({read:async()=>f.saved,save:async()=>{throw Error("Journal darf hier nicht geändert werden");}})});
  f.call=(name,input)=>handlers.get("cloud:"+name)({},input);
  f.client=client;return f;
}
function actions(f, pending) {
  const queue=createWishQueue(),states=[];if(pending)queue.setPending(pending);
  let wishes=[];
  const controller=createStudioWishActions({api:{loadStudioWishActions:ids=>f.call("studio-wish-status",ids),
    submitStudioWishAction:input=>f.call("studio-wish-submit",input)},queue,persist:async()=>true,
    refreshWishes:async()=>{const result=await f.call("load-live-studio-wishes");wishes=Array.isArray(result)?result:[];return Array.isArray(result);},
    getWishes:()=>wishes,getTrack:()=>({id:"song"}),onChange:state=>states.push(state),onQueueChange:()=>{},schedule:()=>0,cancel:()=>{}});
  return {queue,states,controller};
}
function pending() {return {input:{contractVersion:2,operation:"submit",requestId:randomUUID(),submissionId:"synthetic-wish",action:"accept",
  expectedWishRevision:1,expectedState:"queued",expectedPosition:1,expectedSourceUpdatedAt:1,issuedAt:1},trackId:"song"};}

test("Anmeldung ohne bestätigte Sendung und ohne Auftrag fragt alten Endpunkt nicht ab", async()=>{
  const f=fixture(),a=actions(f);a.controller.setIdentity("synthetic-dj");await tick();await a.controller.refresh();
  assert.equal((await f.call("load-live-studio-wishes")).available,false);
  assert.equal(f.requests.length,0);assert.equal(a.states.at(-1).error,false);assert.equal(a.states.at(-1).message,"");
  assert.equal(a.states.at(-1).available,false);a.controller.setIdentity("");
});

test("Älterer oder unbestätigter Wunschvertrag hält offene Belege neutral und verändert kein Journal",async()=>{
  for(const mode of ["legacy","wrong-success"]){
    const f=fixture();f.mode=mode;const p=pending(),a=actions(f,p);f.saved={studioWishSubmission:{uid:"synthetic-dj",body:{requestId:p.input.requestId,sessionId:"old-session"}}};
    const stored=JSON.stringify(f.saved),before=JSON.stringify(a.queue.snapshot());
    a.controller.setIdentity("synthetic-dj");await tick();
    assert.equal(a.states.at(-1).error,false);assert.match(a.states.at(-1).message,/noch nicht verfügbar/);
    assert.equal(JSON.stringify(a.queue.snapshot()),before);assert.equal(JSON.stringify(f.saved),stored);
    assert.deepEqual(f.requests.map(r=>r.body.operation),["status"]);assert.equal(f.requests[0].body.contractVersion,2);
    a.controller.setIdentity("");
  }
});

test("Echte Rechtefehler werden bei einer zulässigen Belegabfrage nicht als Inaktivität ausgegeben",async()=>{
  const f=fixture();f.mode="forbidden";
  await assert.rejects(f.call("studio-wish-status",[randomUUID()]),/nicht freigegeben/);
  assert.equal(f.requests.length,1);
});

test("Geschlossene Wunschannahme erhält die private bestehende Wunschliste des verantwortlichen DJs",async()=>{
  const f=fixture();f.mode="v2";f.confirmed=true;f.open=false;
  const list=await f.call("load-live-studio-wishes");assert.equal(list.length,1);assert.equal(list[0].submissionId,"synthetic-wish");
  assert.deepEqual(f.requests.map(r=>r.body.operation),["queuePage"]);
});

test("Inaktive Sitzung hält unbekannte oder bestätigte Ausgänge; Wiederaufnahme erfolgt einmal nach Freigabe",async()=>{
  const f=fixture();f.mode="v2";const p=pending(),a=actions(f,p);a.controller.setIdentity("synthetic-dj");await tick();
  assert.ok(a.queue.pending);assert.deepEqual(a.queue.ids,[]);assert.equal(a.states.at(-1).error,false);
  f.receipt={requestId:p.input.requestId,submissionId:p.input.submissionId,action:"accept",state:"applied",projectionReady:true,wishActive:true};
  await a.controller.refresh();assert.ok(a.queue.pending);assert.equal(a.states.at(-1).error,false);
  assert.ok(f.requests.every(r=>r.body.operation==="status"),"Keine private Queue und keine Mutation ohne bestätigte eigene Sendung");
  f.confirmed=true;await a.controller.refresh();assert.equal(a.queue.pending,null);assert.deepEqual(a.queue.ids,["song"]);
  await a.controller.refresh();assert.deepEqual(a.queue.ids,["song"]);a.controller.setIdentity("");
});

test("Fehlender Broadcast-Endpunkt verhindert Sourceaufbau und erhält das Vorbereitungsthema",async()=>{
  const f=fixture(),target={id:"default",host:"127.0.0.1",port:8000,tls:false,mountpoint:"/dj01",moderatorId:"1",username:"synthetic",passwordEncrypted:"dGVzdA=="};
  f.saved={showPreparation:{topic:"Dies und Das"}};
  f.client.loadDjAccessBinding=async()=>({access:{...target,password:"synthetic"},targetBindingRevision:"1:2"});
  const control=createBroadcastControl({getClient:async()=>f.client,getStore:()=>({read:async()=>f.saved,save:async()=>{throw Error("Keine Mutation erwartet");}}),
    getAudio:()=>null,schedule:()=>0,cancel:()=>{}});
  const handlers=new Map(),states=[];let engines=0;
  registerBroadcastIpc({ipcMain:{handle:(name,handler)=>handlers.set(name,handler)},BrowserWindow:{getAllWindows:()=>[{webContents:{isDestroyed:()=>false,send:(_name,value)=>states.push(value)}}]},
    broadcastControl:control,app:{},safeStorage:{isAsyncEncryptionAvailable:async()=>true,decryptStringAsync:async()=>"synthetic"},
    diagnostics:{},getSession:()=>null,setSession:()=>{},authorizeBroadcast:async()=>{},readStoredSettings:async()=>f.saved,
    ensureServerProfiles:async()=>({profiles:[target],activeServerId:"default"}),validateServerProfile:value=>value,
    startAudioEngine:async()=>{engines++;},sendAudioCommand:async()=>{},audioEngineAvailable:()=>false});
  await assert.rejects(handlers.get("broadcast:start")({},{}),/noch nicht verfügbar/);
  assert.equal(engines,0);assert.ok(states.every(s=>s.status!=="live"));assert.equal(control.view().confirmed,false);
  assert.equal(control.view().backendUnavailable,true);assert.equal(f.saved.showPreparation.topic,"Dies und Das");
  assert.deepEqual(f.requests.map(r=>r.body.operation),["status"]);control.reset();
});

test("Vorbereitungsthema und öffentlich bestätigtes Thema bleiben getrennt",()=>{
  const nodes=new Map(),node=()=>({hidden:true,textContent:"",dataset:{},classList:{toggle(){}},addEventListener(){},setAttribute(){}});
  const document={querySelector:id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}};
  let publish,expire;
  const window={mischwerk:{onBroadcastControl:callback=>{publish=callback;}},dispatchEvent(){},clearTimeout(){},setTimeout:callback=>{expire=callback;return 1;}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../../src/broadcast-public-ui.js"),"utf8"),{window,Event:class{}});
  const ui=window.MischwerkPublicBroadcastUi.createPublicBroadcastUi({window,document});
  ui.setContext({publicTarget:true,preparationLoaded:true,topic:"Dies und Das",prepared:true});
  assert.match(nodes.get("#public-broadcast-topic").textContent,/^Dies und Das$/);
  assert.equal(nodes.get("#public-broadcast-status").hidden,true);assert.equal(ui.confirmed,false);
  publish({enabled:true,confirmed:false,topic:"Noch nicht öffentlich",backendUnavailable:true,message:"Sendungssteuerung noch nicht verfügbar"});
  assert.match(nodes.get("#public-broadcast-topic").textContent,/Dies und Das/);assert.equal(nodes.get("#public-broadcast-status").dataset.error,"false");
  publish({enabled:true,confirmed:true,topic:"Bestätigtes Thema",wishboxOpen:true,validForMs:1000});
  assert.equal(nodes.get("#public-broadcast-topic").textContent,"Bestätigtes Thema");assert.equal(ui.confirmed,true);
  expire();assert.equal(ui.confirmed,false);assert.match(nodes.get("#public-broadcast-topic").textContent,/^Dies und Das$/);
  ui.reset();assert.equal(nodes.get("#public-broadcast").hidden,true);
});

test("Verspätete Schalterantwort kann neuere Unterbrechung oder Kontowechsel nicht aufheben",async()=>{
  const nodes=new Map(),listeners=new Map();
  const document={querySelector:id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:"",dataset:{},classList:{toggle(){}},
    setAttribute(){},addEventListener:(_event,callback)=>listeners.set(id,callback)});return nodes.get(id);}};
  let publish,release;
  const window={mischwerk:{onBroadcastControl:callback=>{publish=callback;},setBroadcastWishbox:()=>new Promise(resolve=>{release=resolve;})},
    dispatchEvent(){},clearTimeout(){},setTimeout:()=>0};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../../src/broadcast-public-ui.js"),"utf8"),{window,Event:class{}});
  const ui=window.MischwerkPublicBroadcastUi.createPublicBroadcastUi({window,document});
  const live={enabled:true,confirmed:true,wishboxOpen:true,topic:"Öffentlich",validForMs:45000};publish(live);
  listeners.get("#public-wishbox-toggle")();publish({enabled:true,confirmed:false,wishboxOpen:false});
  release({...live,wishboxOpen:false});await tick();assert.equal(ui.confirmed,false);assert.equal(nodes.get("#public-wishbox-state").textContent,"Nicht bestätigt");
  publish(live);listeners.get("#public-wishbox-toggle")();ui.reset();release({...live,wishboxOpen:false});await tick();
  assert.equal(ui.confirmed,false);assert.equal(nodes.get("#public-broadcast").hidden,true);
});
