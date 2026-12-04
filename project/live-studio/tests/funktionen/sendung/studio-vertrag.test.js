"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createFirebaseStudioClient } = require("../../../src/firebase-studio-client");
const { createBroadcastControl } = require("../../../src/broadcast-control");
const { BroadcastProgress } = require("../../../src/broadcast-progress");
const { randomUUID } = require("node:crypto");

test("vorbereitete Wunschbox wird mit erster Freigabe übernommen", async () => {
  for (const open of [false, true]) {
    let stored={},broadcast=null,audio=null;
    const requests=[],views=[];
    const target={host:"localhost",port:8000,tls:false,mountpoint:"/dj01",moderatorId:"1",username:"DJ",password:"synthetic"};
    const client={getIdentity:()=>({uid:"synthetic-dj"}),loadDjAccessBinding:async()=>({access:target,targetBindingRevision:"1:2"}),
      studioBroadcastRequest:async input=>{
        requests.push(input);
        if(input.operation==="status")return {serverTime:100000,supportsWishboxPreparation:true,revision:broadcast?.revision||0,broadcast,commands:[]};
        if(input.operation==="acquire")broadcast={sessionId:randomUUID(),authorityEpoch:randomUUID(),revision:1,state:"reserved",topic:"",wishboxOpen:false,validUntil:145000,targetBindingRevision:"1:2"};
        if(input.operation==="confirmConnection")broadcast={...broadcast,state:"live",revision:2,connectionGeneration:input.connectionGeneration,wishboxOpen:input.wishboxOpen};
        return {serverTime:100000,broadcast,requestId:input.requestId,applied:true};
      }};
    const control=createBroadcastControl({getClient:async()=>client,getStore:()=>({read:async()=>stored,save:async patch=>{stored={...stored,...patch};}}),
      getAudio:()=>audio,onChange:view=>views.push(view),now:()=>100000,schedule:()=>0,cancel:()=>{}});
    await control.prepareStart({server:{...target,id:"default"},password:"synthetic",wishboxOpen:open});
    const generation=randomUUID();
    audio={status:"live",progress:{connectionGeneration:generation},sampleConnectionEvidence:()=>({connectionGeneration:generation,evidence:{confirmationSeq:1,pcmFrames:48000,sourceAudioBytes:4000,progressAgeMs:0}})};
    await control.tick();
    assert.equal(requests.find(input=>input.operation==="confirmConnection").wishboxOpen,open);
    assert.ok(views.filter(view=>view.confirmed).every(view=>view.wishboxOpen===open),"keine zwischenzeitliche Freigabe mit gegenteiliger Auswahl");
    assert.equal(requests.some(input=>input.operation==="setWishbox"),false,"kein nachträgliches Zurückschalten");control.reset();
  }
});

test("Revisionsgebundener Queueabruf liest mehr als 256 Wünsche und verwirft Konfliktseiten", async () => {
  let identity = {}, conflict = true, calls = 0;
  const all = Array.from({ length: 270 }, (_, i) => ({ submissionId: `w-${i}`, text: `Grüße ${i}`,
    displayName: null, origin: null, state: "queued", received: false, wishRevision: 1, arrivalSequence: i+1, position: i+1 }));
  const client = createFirebaseStudioClient({ projectId: "synthetic", getIdToken: async () => "synthetic-token",
    getSessionIdentity: () => identity, requestJson: async (_url, { body }) => {
      calls++; assert.equal(body.contractVersion, 2);
      const offset = Number(body.cursor || 0);
      if (offset === 50 && conflict) { conflict = false; throw Object.assign(new Error("Konflikt"), { providerCode: "revision_conflict" }); }
      return { contractVersion: 2, serverTime: 1000, queueRevision: 2, queueToken:"a".repeat(64),unchanged:false,
        items: all.slice(offset, offset+50), nextCursor: offset+50 >= all.length ? null : String(offset+50), complete: offset+50 >= all.length };
    } });
  assert.equal((await client.loadWishQueueV2()).length,270);
  assert.equal(calls,8);
});

test("Unverändert-Token erhält die Liste; falsche Token und Freigabeverlust verwerfen den Cache", async () => {
  let mode="full",release,identity={},inputs=[];
  const item={submissionId:"token-wish",text:"Prüfwunsch",displayName:null,origin:"web",state:"queued",wishRevision:1,arrivalSequence:1,position:1};
  const client=createFirebaseStudioClient({projectId:"demo-token",getIdToken:async()=>"synthetic",getSessionIdentity:()=>identity,
    requestJson:async(_url,{body})=>{
      inputs.push(body);
      if(mode==="delayed")await new Promise(resolve=>release=resolve);
      return {contractVersion:2,serverTime:1000,queueRevision:1,queueToken:(mode==="wrong"?"b":"a").repeat(64),
        unchanged:mode==="unchanged"||mode==="wrong",items:mode==="unchanged"||mode==="wrong"?[]:[item],nextCursor:null,complete:true};
    }});
  const first=await client.loadWishQueueV2();mode="unchanged";
  assert.equal(await client.loadWishQueueV2(),first);assert.equal(inputs.at(-1).knownQueueToken,"a".repeat(64));
  mode="wrong";await assert.rejects(client.loadWishQueueV2(),/gespeicherten Bestand/);
  mode="full";await client.loadWishQueueV2();assert.equal(inputs.at(-1).knownQueueToken,undefined);
  mode="delayed";const late=client.loadWishQueueV2();await new Promise(resolve=>setImmediate(resolve));
  client.clearWishQueueV2Cache();release();await assert.rejects(late,/Wunschfreigabe/);
  mode="full";identity={};await client.loadWishQueueV2();assert.equal(inputs.at(-1).knownQueueToken,undefined);
});

test("Verlorene Reservierungsantwort wird über denselben dauerhaften Beleg geklärt", async () => {
  let stored = {}, lease = null, lost = true, time = 100000;
  const commands = new Map(), operations = [];
  const target = { host:"localhost",port:8000,tls:false,mountpoint:"/dj01",moderatorId:"1",username:"DJ",password:"synthetic" };
  const identity = { uid: "synthetic-dj" };
  const client = { getIdentity: () => identity,
    loadDjAccessBinding: async () => ({access:target,targetBindingRevision:"1:2"}),
    async studioBroadcastRequest(input) {
      if (input.operation === "status") return {contractVersion:2,serverTime:time,revision:lease?.revision||0,broadcast:lease,candidate:null,
        commands:(input.requestIds||[]).filter(id=>commands.has(id)).map(id=>({requestId:id,result:commands.get(id)}))};
      operations.push(input);
      if (input.operation === "acquire") lease = {sessionId:randomUUID(),authorityEpoch:randomUUID(),revision:1,state:"reserved",topic:"",validUntil:time+45000,targetBindingRevision:"1:2"};
      const result={contractVersion:2,serverTime:time,requestId:input.requestId,applied:true,broadcast:lease,candidate:null};
      commands.set(input.requestId,result);
      if (lost) {lost=false;throw new Error("Antwort verloren");}
      return result;
    } };
  const control = createBroadcastControl({getClient:async()=>client,getStore:()=>({read:async()=>stored,save:async patch=>{stored={...stored,...patch};}}),
    getAudio:()=>null,now:()=>time,schedule:()=>0,cancel:()=>{}});
  await assert.rejects(control.prepareStart({server:{...target,id:"default"},password:"synthetic"}),/Antwort verloren/);
  await control.prepareStart({server:{...target,id:"default"},password:"synthetic"});
  assert.equal(operations.filter(op=>op.operation==="acquire").length,1);
  assert.equal(stored.broadcastControl.pending,null);
  assert.ok(stored.broadcastControl.lease.sessionId);
  assert.throws(()=>control.claimIntro(),/noch nicht/);
  await control.prepareStart({server:{...target,id:"custom"},password:"synthetic"});
  assert.equal(control.view().enabled,false,"Zusätzliche Ziele aktivieren keine öffentliche Sendung");
  control.reset();
});

test("Sourcefortschritt ist generationstreu und stoppt bei Unterbrechung", () => {
  let now=0;
  const progress=new BroadcastProgress({now:()=>now});
  const first=progress.begin(); progress.pcm(3528);progress.source(400,first);
  assert.equal(progress.sample().evidence.pcmFrames,441);
  now=5001;assert.equal(progress.sample(),null);
  progress.invalidate();progress.source(200,first);assert.equal(progress.sample(),null);
});

test("Reservierung vor dem Sourceaufbau erneut prüfen und zusätzliche Ziele unabhängig lassen", async () => {
  let time = 100000, stored = {}, lease = null, revision = 0, rejectBinding = false, reads = 0;
  const operations = [], identity = { uid: "synthetic-dj" };
  const target = { host:"localhost",port:8000,tls:false,mountpoint:"/dj01",moderatorId:"1",username:"DJ",password:"synthetic" };
  const client = { getIdentity: () => identity,
    loadDjAccessBinding: async () => ({access:target,targetBindingRevision:"1:2"}),
    async studioBroadcastRequest(input) {
      operations.push(input);
      if (input.operation === "status") return {serverTime:time,revision,broadcast:lease,candidate:null,commands:[]};
      if (input.operation === "acquire") lease = {sessionId:randomUUID(),authorityEpoch:randomUUID(),revision:++revision,
        state:"reserved",topic:"",validUntil:time+45000,targetBindingRevision:"1:2"};
      if (input.operation === "renewReservation") {
        if (rejectBinding) throw Object.assign(new Error("Zentraler Sendezugang wurde geändert"),{status:409});
        assert.equal(input.sessionId,lease.sessionId);
        assert.equal(input.authorityEpoch,lease.authorityEpoch);
        assert.equal(input.targetBindingRevision,"1:2");
        assert.equal(Object.hasOwn(input,"expectedRevision"),false);
        assert.equal(Object.hasOwn(input,"evidence"),false,"Vor dem Audioaufbau wird kein Fortschritt erfunden");
        lease={...lease,validUntil:time+45000,revision:++revision};
      }
      return {serverTime:time,requestId:input.requestId,applied:true,broadcast:lease,candidate:null};
    } };
  const control = createBroadcastControl({getClient:async()=>{reads++;return client;},
    getStore:()=>({read:async()=>stored,save:async patch=>{stored={...stored,...patch};}}),
    getAudio:()=>null,now:()=>time,schedule:()=>0,cancel:()=>{}});
  await control.assertReservation();
  assert.equal(reads,0,"Zusätzliche lokale Profile benötigen keine öffentliche Sitzung");
  await control.prepareStart({server:{...target,id:"default"},password:"synthetic"});
  time+=30000;
  await control.assertReservation();
  assert.equal(lease.validUntil,time+45000,"Unmittelbare Vorbereitung verlängert die echte Reservierung");
  rejectBinding=true;
  await assert.rejects(control.assertReservation(),/Sendezugang wurde geändert/);
  const renewals=operations.filter(input=>input.operation==="renewReservation").length;
  time+=45001;
  await assert.rejects(control.assertReservation(),/Reservierung ist nicht mehr gültig/);
  assert.equal(operations.filter(input=>input.operation==="renewReservation").length,renewals,
    "Eine abgelaufene Sitzung wird nicht durch die letzte Prüfung wiederbelebt");
  await control.prepareStart({server:{...target,id:"custom"},password:"synthetic"});
  const before=reads;
  await control.assertReservation();
  assert.equal(reads,before);
  control.reset();
});
