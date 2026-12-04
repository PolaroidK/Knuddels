"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createSettingsStore } = require("../../../src/settings-store");
const { registerShowPreparationIpc, sanitizeShowPreparation } = require("../../../src/show-preparation");
const { createShowAudio } = require("../../../src/show-audio");
const { registerBroadcastIpc } = require("../../../src/broadcast-ipc");

test("Die Sendungsvorbereitung bleibt profilgebunden, abbrechbar und übergibt geordnet", async () => {
  const work = path.resolve(__dirname, "../../../../../build/live-studio/test-work");
  await fs.mkdir(work, {recursive:true});
  const directory = await fs.mkdtemp(path.join(work, "show-preparation-"));
  const stores = ["erstes", "zweites"].map(name => createSettingsStore(path.join(directory, name + ".json")));
  let active = 0;
  const handlers = new Map();
  const jingleFiles = new Map([["intro", "fixture"], ["outro", "fixture"]]);
  registerShowPreparationIpc({ipcMain:{handle:(key,callback)=>handlers.set(key,callback)},
    readStoredSettings:()=>stores[active].read(), saveStoredSettings:input=>stores[active].save(input), jingleFiles});
  const load = () => handlers.get("show:load-preparation")();
  const save = input => handlers.get("show:save-preparation")({}, input);
  const none = {introTrackId:null,outroTrackId:null,topic:"",wishboxOpen:true};
  assert.deepEqual(await load(), none);
  await stores[0].save({library:{queue:["song"]}});
  await save({introTrackId:"intro",outroTrackId:"outro",ignored:"kein zusätzliches Feld"});
  assert.deepEqual((await stores[0].read()).library.queue, ["song"]);
  active = 1;
  assert.deepEqual(await load(), none, "neue Profile übernehmen keine fremde Jingle-Auswahl");
  await save({outroTrackId:"outro"});
  active = 0;
  assert.deepEqual(await load(), {introTrackId:"intro",outroTrackId:"outro",topic:"",wishboxOpen:true});
  await save({introTrackId:"intro",outroTrackId:"outro",topic:"Nächtliche Grüße"});
  assert.equal((await load()).topic,"Nächtliche Grüße");
  await save({...(await load()),wishboxOpen:false});
  assert.equal((await load()).wishboxOpen,false,"Start ohne Wunschbox bleibt im eigenen Profil gespeichert");
  active=1; assert.equal((await load()).wishboxOpen,true,"anderes Konto übernimmt die Auswahl nicht"); active=0;
  jingleFiles.delete("intro");
  assert.equal((await load()).introTrackId, "intro", "fehlende Auswahl bleibt zur ausdrücklichen Korrektur sichtbar");
  await assert.rejects(save({introTrackId:"intro"}), /nicht mehr verfügbar/);
  await save(none);
  assert.deepEqual(await load(), none);
  for (const invalid of [[],null,{introTrackId:7},{outroTrackId:"bad\n"},{topic:"x".repeat(81)},{topic:"Zeile\n"},{wishboxOpen:0},{wishboxOpen:"false"}]) assert.throws(()=>sanitizeShowPreparation(invalid));

  let emit, send;
  const audio = createShowAudio({window:{setTimeout,clearTimeout,mischwerk:{
    onAudioEvent:callback=>{emit=callback;}, audioCommand:command=>send(command),
  }}});
  send = async command => { emit({type:"jingle-ended",playbackId:command.playbackId}); return {duration:.001}; };
  await audio.playJingle("kurz");
  let command;
  send = async input => {command=input; return {duration:.1};};
  let finished = false;
  const waiting = audio.playJingle("lang").then(()=>{finished=true;});
  emit({type:"jingle-ended",playbackId:"fremder-ablauf"});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(finished,false);
  emit({type:"jingle-ended",playbackId:command.playbackId});
  await waiting;
  const stopped = audio.playJingle("abbrechen");
  audio.cancel();
  await assert.rejects(stopped,/abgebrochen/);
  const failed = audio.playJingle("geraet");
  emit({type:"engine-stopped"});
  await assert.rejects(failed,/Audiokomponente/);
  send = async()=>{throw new Error("Datei fehlt");};
  await assert.rejects(audio.playJingle("fehlt"),/Datei fehlt/);
  for (const deck of ['A', 'B']) {
    let complete = false;
    const waitingTrack = audio.waitForMusicEnd({ A: { playing: deck === 'A' }, B: { playing: deck === 'B' } }).then(() => { complete = true; });
    emit({ type: 'ended', deck: deck === 'A' ? 'B' : 'A' });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(complete, false, 'Das Ende eines anderen Decks startet kein Outro.');
    emit({ type: 'ended', deck }); await waitingTrack;
    assert.equal(complete, true, 'Erst das tatsächliche Dateiende gibt das Outro frei.');
  }
  await audio.waitForMusicEnd({ A: { playing: false }, B: { playing: false } });
  const cancelledTrack = audio.waitForMusicEnd({ A: { playing: true } });
  audio.cancel(); await assert.rejects(cancelledTrack, /abgebrochen/);
  const brokenTrack = audio.waitForMusicEnd({ B: { playing: true } });
  emit({ type: 'engine-stopped' }); await assert.rejects(brokenTrack, /Audiokomponente/);
  const failedTrack = audio.waitForMusicEnd({ B: { playing: true } });
  emit({ type: 'error', deck: 'B' }); await assert.rejects(failedTrack, /vollständig ausgespielt/);
  let releaseRead, session = null, engineStarts = 0;
  const status = [], broadcastHandlers = new Map();
  registerBroadcastIpc({ipcMain:{handle:(name,callback)=>broadcastHandlers.set(name,callback)},
    BrowserWindow:{getAllWindows:()=>[{webContents:{isDestroyed:()=>false,send:(_name,value)=>status.push(value)}}]},
    app:{},safeStorage:{isAsyncEncryptionAvailable:async()=>true,decryptStringAsync:async()=>"nur-lokaler-test"},
    diagnostics:{},getSession:()=>session,setSession:value=>{session=value;},authorizeBroadcast:async()=>{},
    readStoredSettings:()=>new Promise(resolve=>{releaseRead=resolve;}),
    ensureServerProfiles:async()=>({profiles:[{id:"local",passwordEncrypted:"dGVzdA=="}],activeServerId:"local"}),
    validateServerProfile:value=>value,startAudioEngine:async()=>{engineStarts++;},sendAudioCommand:async()=>{},audioEngineAvailable:()=>false});
  const starting = broadcastHandlers.get("broadcast:start")();
  await new Promise(resolve => setImmediate(resolve));
  await broadcastHandlers.get("broadcast:stop")();
  releaseRead({});
  assert.deepEqual(await starting,{status:"offline"});
  assert.equal(engineStarts,0,"abgebrochener Start darf nach späterem Laden keine Verbindung aufbauen");
  let stopOptions;
  session={stop:async options=>{stopOptions=options;return {drained:true};}};
  assert.equal((await broadcastHandlers.get("broadcast:stop")({}, {drain:true})).drained,true);
  assert.equal(stopOptions.drain,true);
  await require('../../hilfen/dj-uebergabe.cjs').runDjHandoverSimulation();
  console.log(JSON.stringify({profileIsolation:true,optionalSelections:true,missingJingleValidation:true,
    completionBeforeCommandReply:true,ignoresOtherPlayback:true,cancellation:true,audioFailure:true,cancelledStartStaysOffline:true}));
});
