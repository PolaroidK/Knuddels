"use strict";
// Verlangt das Benötigte selbst (siehe tests/hilfen/voraussetzungen.cjs).
require("node:test").before(() => { const v = require("../../hilfen/voraussetzungen.cjs"); v.audioEngine(); });
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const readline = require("node:readline");
const {spawn,spawnSync} = require("node:child_process");
const {once} = require("node:events");
const {BroadcastSession} = require("../../../src/broadcast");
const {createShowAudio} = require('../../../src/show-audio');
const root = path.resolve(__dirname, "../../..");
const ffmpeg = path.join(root,"../../build/live-studio/ffmpeg-runtime/ffmpeg.exe");
const work = path.join(root,"../../build/live-studio/test-work");
fs.mkdirSync(work,{recursive:true});
const directory = fs.mkdtempSync(path.join(work,"show-runtime-"));
const fixture = path.join(directory,"Jingle mit Endsignal.wav");
// Ein anderer Ton in den letzten 60 ms macht ein vorzeitiges Ende messbar.
const made = spawnSync(ffmpeg,["-v","error","-f","lavfi","-i",
  "aevalsrc='0.2*sin(2*PI*if(lt(t,0.94),440,1760)*t)':s=44100:d=1","-ac","2","-y",fixture],{windowsHide:true});
assert.equal(made.status,0,made.stderr?.toString());
let engine,server,session,source,request=0,ready=false;
const pending=new Map(),events=[],encoded=[];
const audioObservers = new Set();
const showAudio = createShowAudio({ window: { setTimeout, clearTimeout, mischwerk: {
  onAudioEvent: callback => audioObservers.add(callback),
  audioCommand: ({ action, ...values }) => send(action, values),
} } });
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(predicate,label) {
  const end=Date.now()+8000;
  while (!predicate()) {if(Date.now()>end)throw new Error(label);await sleep(5);}
}
function send(action,values={}) {
  const id="show-test-"+(++request);
  const result=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error("Audiobefehl ohne Antwort: "+action));},6000);
    pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});
  });
  engine.stdin.write(JSON.stringify({id,action,...values})+"\n");
  return result;
}
function decode(file) {
  const decoded=spawnSync(ffmpeg,["-v","error","-i",file,"-f","f32le","-ac","1","-ar","44100","pipe:1"],{windowsHide:true,maxBuffer:16000000});
  assert.equal(decoded.status,0,decoded.stderr?.toString());
  return Array.from({length:decoded.stdout.length/4},(_,i)=>decoded.stdout.readFloatLE(i*4));
}
function rms(values){return Math.sqrt(values.reduce((sum,v)=>sum+v*v,0)/Math.max(1,values.length));}
async function main() {
  engine=spawn(path.join(root,"../../build/live-studio/audio-engine/Mischwerk.AudioEngine.exe"),[],{windowsHide:true,stdio:["pipe","pipe","pipe"]});
  readline.createInterface({input:engine.stdout}).on("line",line=>{
    const message=JSON.parse(line);events.push(message);
    for (const observer of audioObservers) observer(message);
    if(message.type==="ready")ready=true;
    const task=pending.get(message.id);
    if(task){pending.delete(message.id);if(message.type==="error")task.reject(new Error(message.message));else task.resolve(message.result);}
  });
  await wait(()=>ready,"Audioprozess nicht bereit");
  server=net.createServer(socket=>{
    source=socket;
    let header=Buffer.alloc(0),accepted=false;
    socket.on("data",chunk=>{
      if(accepted){encoded.push(chunk);return;}
      header=Buffer.concat([header,chunk]);const index=header.indexOf("\r\n\r\n");if(index<0)return;
      assert.match(header.subarray(0,index).toString(),/^PUT \/show-test HTTP\/1.1/);
      accepted=true;encoded.push(header.subarray(index+4));socket.write("HTTP/1.1 200 OK\r\n\r\n");
    });
  });
  server.listen(0,"127.0.0.1");await once(server,"listening");
  session=new BroadcastSession({server:{host:"127.0.0.1",port:server.address().port,mountpoint:"/show-test",username:"local",bitrateKbps:320},
    password:"nur-lokaler-test",app:{isPackaged:false},onStatus:()=>{},
    attachAudio:command=>send(command.action,{host:command.host,port:command.port}),
    detachAudio:options=>send("broadcast-detach",options)});
  await session.start();
  const prepared=await send("jingle-prepare",{path:fixture,trackId:"intro"});
  assert.equal(prepared.playing,false);assert.equal(prepared.prepared,true);
  await sleep(200);
  const played=await send("jingle-play",{path:fixture,trackId:"intro",playbackId:"intro-test"});
  assert.equal(played.playing,true);
  await wait(()=>events.some(e=>e.type==="jingle-ended"&&e.playbackId==="intro-test"),"Intro-Ende fehlt");
  for (const deck of ['A', 'B']) {
    await sleep(120);
    await send('load', { deck, path: fixture });
    const musicEnd = showAudio.waitForMusicEnd({ [deck]: { playing: true } });
    await send('play', { deck });
    await musicEnd;
    assert.ok(events.some(event => event.type === 'ended' && event.deck === deck));
  }
  await sleep(120);
  // Eine Musikblende betrifft nur Decks, niemals den folgenden Sendejingle.
  await send("music-fade",{value:0,durationMs:50,fadeId:"finish-music"});
  await wait(()=>events.some(e=>e.type==="music-fade-ended"&&e.fadeId==="finish-music"),"Musikblende ohne Ende");
  await send("jingle-prepare",{path:fixture,trackId:"outro"});
  await send("jingle-play",{path:fixture,trackId:"outro",playbackId:"outro-test"});
  await wait(()=>events.some(e=>e.type==="jingle-ended"&&e.playbackId==="outro-test"),"Outro-Ende fehlt");
  const ended=once(source,"end");
  const stop=await session.stop({drain:true});
  await ended;
  assert.equal(stop.drained,true,"PCM, Encoder und Quellsocket sind vollständig geleert");
  const output=path.join(directory,"Vollstaendiger Sendemix.mp3");
  fs.writeFileSync(output,Buffer.concat(encoded));
  const pcm=decode(output);
  const windows=[];
  for(let i=0;i+441<=pcm.length;i+=441)windows.push({start:i,rms:rms(pcm.slice(i,i+441))});
  const segments=[];
  for(const w of windows)if(w.rms>.04){const previous=segments.at(-1);if(previous&&w.start-previous.end<2205)previous.end=w.start+441;else segments.push({start:w.start,end:w.start+441});}
  assert.equal(segments.length,4,"Intro, vollständiger Titel von A, vollständiger Titel von B und Outro; vorbereitete Dateien bleiben stumm");
  for(const [index,segment]of segments.entries()){
    const seconds=(segment.end-segment.start)/44100;
    assert.ok(seconds>=.98&&seconds<=1.04,`Jingle ${index}: vollständige Länge ${seconds}`);
    const begin=rms(pcm.slice(segment.start+220,segment.start+1102));
    const middle=rms(pcm.slice(segment.start+4410,segment.start+8820));
    assert.ok(Math.abs(begin/middle-1)<.12,`Jingle ${index}: Originalpegel sofort ab dem Anfang`);
    assert.ok(Math.abs(middle-Math.sqrt(.02))<.01,`Jingle ${index}: keine zusätzliche Absenkung`);
    const tail=pcm.slice(segment.end-1543,segment.end-220);
    const crossings=tail.reduce((count,value,i)=>count+(i>0&&value*tail[i-1]<0?1:0),0);
    assert.ok(crossings>85,`Jingle ${index}: letzter 1760-Hz-Marker erhalten (${crossings})`);
  }
  assert.equal(events.filter(e=>e.type==="jingle-ended"&&e.playbackId==="outro-test").length,1);
  await send("jingle-play",{path:fixture,trackId:"abbruch",playbackId:"cancel-test"});
  await send("jingle-stop");
  assert.ok(events.some(e=>e.type==="jingle-stopped"&&e.playbackId==="cancel-test"));
  assert.ok(!events.some(e=>e.type==="jingle-ended"&&e.playbackId==="cancel-test"));
  console.log(JSON.stringify({nativeJingles:true,nativeDeckEndBeforeOutro:true,deckAAndBFinishCompletely:true,preparedJingleSilent:true,originalLevelFromFirstTone:true,
    fullIntroAndOutro:true,last60MillisecondsPreserved:true,musicFadeDoesNotLowerJingles:true,encoderDrained:true,explicitAbort:true}));
}
test("Intro, Musik und Outro laufen mit der echten Audioengine bis zum geordneten Ende", async () => {
  try { await main(); }
  finally {
    await session?.stop({notify:false}).catch(()=>{});
    source?.destroy();server?.close();
    if(engine){engine.stdin.end();await Promise.race([once(engine,"exit"),sleep(2000)]);if(engine.exitCode===null)engine.kill();}
  }
});
