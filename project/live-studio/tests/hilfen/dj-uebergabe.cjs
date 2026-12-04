"use strict";

const assert = require("node:assert/strict");
const { createDjHandoverController } = require("../../src/dj-handover-controller");
const flush = async () => { for (let i=0;i<4;i++) await new Promise(resolve=>setImmediate(resolve)); };
const clone = value => value == null ? value : structuredClone(value);
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}

class Element {
  constructor() { this.hidden=false;this.disabled=false;this.open=false;this.textContent="";this.value="";this.dataset={};this.options=[];this.handlers=new Map(); }
  addEventListener(type,fn) { this.handlers.set(type,fn); }
  setAttribute(name,value) { (this.attributes ||= new Map()).set(name,value); }
  removeAttribute(name) { this.attributes?.delete(name); }
  change(value) { this.value=value;this.handlers.get("change")?.(); }
  click() { if(!this.disabled) this.handlers.get("click")?.(); }
  showModal() { this.open=true; }
  close() { this.open=false;this.handlers.get("close")?.(); }
  replaceChildren(...items) { this.options=items;this.value=items[0]?.value || ""; }
  add(option) { this.options.push(option); }
  get selectedOptions() { return this.options.filter(option=>option.value===this.value); }
}

async function world() {
  const state={document:null,steps:[],serial:0,peers:[]};
  function peer(uid, live) {
    const elements=new Map();
    const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
    get("#dj-handover-dialog").querySelector=get;
    const timers=new Map();let serial=0;
    const result={uid,get,calls:[],loadOverride:null,listOverride:null,failIntro:false,failConnect:false,failOutro:false};
    const broadcast={state:live?"live":"offline",presenterName:uid,
      async prepareIncomingHandover() { result.calls.push("prepare");if(result.prepareOverride)await result.prepareOverride(); },
      async connectIncomingHandover() { result.calls.push("connect-muted");if(result.failConnect)throw new Error("Testverbindung abgelehnt");broadcast.state="live"; },
      async abortIncomingHandover() { result.calls.push("abort");broadcast.state="offline"; },
      async finishOutgoingHandover() { result.calls.push("outro");if(result.failOutro)throw new Error("Test-Outro fehlt");broadcast.state="offline"; },
      async startIncomingHandoverIntro() { result.calls.push("intro");if(result.failIntro)throw new Error("Test-Intro fehlt"); },
    };
    const api={
      async listDjAccounts() { return result.listOverride ? result.listOverride() : [{uid:"alpha",username:"DJ Alpha"},{uid:"beta",username:"DJ Beta"}]; },
      async loadDjHandover() { return result.loadOverride ? result.loadOverride() : clone(state.document); },
      async createDjHandover(input) {
        state.document={...input,fromUid:uid,requestId:"handover-"+(++state.serial),status:"offered",expiresAt:new Date(Date.now()+120000).toISOString()};
        state.steps.push("offered");return clone(state.document);
      },
      async transitionDjHandover({requestId,status}) {
        assert.equal(requestId,state.document.requestId,"eine Antwort darf keine andere Übergabe verändern");
        state.document={...state.document,status};state.steps.push(status);return clone(state.document);
      },
    };
    result.broadcast=broadcast;
    result.controller=createDjHandoverController({document:{querySelector:get},broadcast,window:{
      mischwerk:api,Option:class {constructor(text,value){this.textContent=text;this.value=value;this.dataset={};}},
      setTimeout(fn){const id=++serial;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);},
    }});
    result.controller.setIdentity(uid,uid);
    state.peers.push(result);return result;
  }
  state.a=peer("alpha",true);state.b=peer("beta",false);
  state.close=()=>state.peers.forEach(p=>p.controller.stop());
  state.offer=async()=>{
    state.a.get("#dj-handover-button").click();await flush();
    assert.deepEqual(state.a.get("#dj-handover-recipient").options.map(option=>option.textContent),["DJ auswählen …","DJ Beta"]);
    state.a.get("#dj-handover-recipient").change("beta");
    state.a.get("#dj-handover-offer").click();await flush();await state.b.controller.refresh();
  };
  state.accept=async()=>{state.b.get("#dj-handover-accept").click();await flush();};
  await flush();return state;
}

async function runDjHandoverSimulation() {
  const results=[];
  async function check(name,test) {
    const w=await world();
    try { await test(w);results.push({name,passed:true}); }
    catch(error) { results.push({name,passed:false,error:error.message}); }
    finally { w.close(); }
  }
  await check("Zwei DJs: vollständige Übergabe und doppelte Statusmeldungen",async w=>{
    await w.offer();await w.accept();
    assert.deepEqual(w.b.calls,["prepare","connect-muted"]);
    await w.a.controller.refresh();await w.a.controller.refresh();
    await w.b.controller.refresh();await w.b.controller.refresh();
    assert.deepEqual(w.steps,["offered","accepted","ready","outro","outro-complete","intro","complete"]);
    assert.deepEqual(w.a.calls,["outro"]);assert.deepEqual(w.b.calls,["prepare","connect-muted","intro"]);
    assert.equal(w.a.broadcast.state,"offline");assert.equal(w.b.broadcast.state,"live");
  });
  await check("Ablehnen erhält die laufende Sendung",async w=>{
    await w.offer();w.b.get("#dj-handover-decline").click();await flush();
    assert.equal(w.document.status,"declined");assert.equal(w.a.broadcast.state,"live");assert.deepEqual(w.b.calls,[]);
  });
  await check("Abbruch trennt den stumm wartenden Empfänger",async w=>{
    await w.offer();await w.accept();w.document.status="cancelled";await w.b.controller.refresh();
    assert.equal(w.b.calls.at(-1),"abort");assert.equal(w.a.broadcast.state,"live");
  });
  await check("Verbindungsfehler wird angezeigt und aufgeräumt",async w=>{
    await w.offer();w.b.failConnect=true;await w.accept();
    assert.equal(w.document.status,"cancelled");assert.equal(w.b.calls.at(-1),"abort");
    assert.equal(w.b.get("#dj-handover-notice").hidden,false);
    assert.match(w.b.get("#dj-handover-notice-text").textContent,/Testverbindung/);
  });
  await check("Abgelaufene Anfrage räumt den wartenden Empfänger auf",async w=>{
    await w.offer();await w.accept();w.document.expiresAt=new Date(Date.now()-1000).toISOString();await w.b.controller.refresh();
    assert.equal(w.b.calls.at(-1),"abort");assert.equal(w.b.broadcast.state,"offline");
  });
  await check("Verschwundene Anfrage räumt den wartenden Empfänger auf",async w=>{
    await w.offer();await w.accept();w.document=null;await w.b.controller.refresh();
    assert.equal(w.b.calls.at(-1),"abort");
  });
  await check("Verspätete Abfrage nach Abmelden startet kein Outro",async w=>{
    await w.offer();await w.accept();const pending=deferred();w.a.loadOverride=()=>pending.promise;
    const polling=w.a.controller.refresh();await flush();const old=clone(w.document);w.a.controller.stop();pending.resolve(old);await polling;
    assert.deepEqual(w.a.calls,[]);assert.equal(w.a.get("#dj-handover-notice").hidden,true);
  });
  await check("Verspätete DJ-Liste öffnet nach Abmelden keinen Dialog",async w=>{
    const pending=deferred();w.a.listOverride=()=>pending.promise;w.a.get("#dj-handover-button").click();await flush();
    w.a.controller.stop();pending.resolve([{uid:"beta",username:"DJ Beta"}]);await flush();
    assert.equal(w.a.get("#dj-handover-dialog").open,false);
  });
  await check("Introfehler bleibt sichtbar und beendet die Übernahme",async w=>{
    await w.offer();await w.accept();await w.a.controller.refresh();w.b.failIntro=true;await w.b.controller.refresh();
    assert.equal(w.document.status,"intro","Nach bestätigtem Transfer darf keine alte Verantwortung wiederhergestellt werden");
    assert.equal(w.b.calls.at(-1),"abort");
    const attempts=w.b.calls.filter(call=>call==='intro').length;
    await w.b.controller.refresh();
    assert.equal(w.b.calls.filter(call=>call==='intro').length,attempts,"Ein gescheitertes Intro wird nicht automatisch wiederholt");
    assert.equal(w.b.get("#dj-handover-notice").hidden,false);assert.match(w.b.get("#dj-handover-notice-text").textContent,/Test-Intro/);
  });
  await check("Abmelden während der Vorbereitung veröffentlicht keine Sendebereitschaft",async w=>{
    await w.offer();const pending=deferred();w.b.prepareOverride=()=>pending.promise;
    w.b.get("#dj-handover-accept").click();await flush();w.b.controller.stop();pending.resolve();await flush();
    assert.deepEqual(w.steps,["offered"]);assert.deepEqual(w.b.calls,["prepare","abort"]);
    assert.equal(w.b.get("#dj-handover-notice").hidden,true);
  });
  await check("Kontowechsel verwirft Antworten des vorherigen DJs",async w=>{
    await w.offer();await w.accept();const pending=deferred();w.a.loadOverride=()=>pending.promise;
    const polling=w.a.controller.refresh();await flush();w.a.controller.setIdentity("gamma","DJ Gamma");
    pending.resolve(clone(w.document));await polling;await flush();
    assert.deepEqual(w.a.calls,[]);assert.equal(w.a.get("#dj-handover-notice").hidden,true);
  });
  await check("Outrofehler bleibt auch nach der nächsten Abfrage sichtbar",async w=>{
    await w.offer();await w.accept();w.a.failOutro=true;await w.a.controller.refresh();await w.a.controller.refresh();
    assert.equal(w.document.status,"cancelled");assert.equal(w.a.get("#dj-handover-notice").hidden,false);
    assert.match(w.a.get("#dj-handover-notice-text").textContent,/Test-Outro/);
  });
  const failures=results.filter(result=>!result.passed);
  console.log(JSON.stringify({djHandoverSimulation:results},null,2));
  if(failures.length)throw new Error(`${failures.length} von ${results.length} DJ-Übergabesimulationen fehlgeschlagen.`);
  return results;
}
module.exports={runDjHandoverSimulation};
if(require.main===module)runDjHandoverSimulation().catch(error=>{console.error(error.message);process.exitCode=1;});
