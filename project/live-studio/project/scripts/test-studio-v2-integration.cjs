"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs/promises"),path=require("node:path"),net=require("node:net");
const {spawnSync}=require("node:child_process"),{once}=require("node:events"),{randomUUID,createHmac}=require("node:crypto");
const {launchStudio}=require("./studio-v2-package-fixture.cjs");
const {until,sleep}=require("./cdp-test-client.cjs");
const positional=process.argv.slice(2).filter(value=>!value.startsWith("--"));
const root=path.resolve(__dirname,"../.."), packageDirectory=path.resolve(positional[0]||path.join(root,"../../build/live-studio/studio-v2-package/app/win-unpacked"));
const fixturePath=path.resolve(positional[1]||path.join(root,"../../build/android-radio/studio-v2/emulator-fixture.json"));
// Backend-Module und Testvorgaben stammen aus dem führenden Radio-Bereich, aufgelöst über die Bereichswurzel.
const radioProject=path.resolve(root,"../android-radio/project");
const harnessUrl=process.env.STUDIO_V2_HARNESS_URL||"http://127.0.0.1:15002";
const volumeOnly=process.argv.includes("--volume-only");
const latencyOnly=process.argv.includes("--latency-only");
const longCountdown=!process.argv.includes("--quick-start")&&!volumeOnly&&!latencyOnly;
const studios=[],sockets=new Set(),active=new Map(),counts=new Map(),metadata=[];
let server,db,adminApp,deleteApp,work,volumeCleanup;
// Ausschließlich synthetischer Hörerproduzent des Testprogramms; kein Studio-Produktweg.
async function nativeFixture(fixture,fields){
  const payload=JSON.stringify({contractVersion:2,transportId:"studio-package-volume-fixture",requestId:randomUUID(),
    wishSubmissions:[],ownWishQueries:[],ownerDeletions:[],...fields});
  const ts=String(Date.now()),nonce=randomUUID().replaceAll("-","").slice(0,16);
  const sig=createHmac("sha256",fixture.hmacKey).update(`v1.${ts}.${nonce}.${payload}`,"utf8").digest("hex");
  const response=await fetch(harnessUrl+"/publishKnuddelsState",{method:"POST",
    headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({payload,ts,nonce,sig})});
  const result=await response.json();assert.equal(response.status,200,JSON.stringify(result));assert.equal(result.accepted,true);
  return result;
}
async function post(route,account,body){
  assert.match(harnessUrl,/^http:\/\/127\.0\.0\.1:\d+\/?$/);
  const r=await fetch(harnessUrl+"/"+route,{method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+account.idToken},body:JSON.stringify(body)});
  const result=await r.json();if(!r.ok)throw Error(route+": "+(result.error?.code||r.status));return result;
}
const runtimeExpression=expression=>`(()=>{const runtime=process.getBuiltinModule('module').createRequire(process.resourcesPath+'/app.asar/package.json')('./src/main.js');return ${expression};})()`;
async function editTopic(studio,topic){
  await studio.page.evaluate("document.querySelector('#topic-edit').click()");
  await until(()=>studio.page.evaluate("!document.querySelector('#topic-editor').hidden"),"Thema kann nicht direkt bearbeitet werden");
  await studio.page.evaluate(`document.querySelector('#show-topic').value=${JSON.stringify(topic)};document.querySelector('#topic-editor [value=save]').click()`);
  await until(()=>studio.page.evaluate("document.querySelector('#topic-editor').hidden"),"Themenänderung bleibt offen");
}
async function prepare(studio,topic,intro=true){
  await editTopic(studio,topic);
  await studio.page.evaluate("for(const d of document.querySelectorAll('dialog[open]'))d.close();document.querySelector('#broadcast-button').click()");
  await until(()=>studio.page.evaluate("document.querySelector('#broadcast-start-dialog').open"),"Sendevorbereitung fehlt");
  await studio.page.evaluate(`document.querySelector('#show-intro').value=${JSON.stringify(intro?studio.introId:"")};document.querySelector('#show-outro').value=${JSON.stringify(studio.outroId)};document.querySelector('#broadcast-start-dialog button[value="start"]').click()`);
  await until(()=>studio.page.evaluate("!document.querySelector('#broadcast-start-dialog').open"),"Vorbereitung bleibt offen");await sleep(150);
}
async function confirmed(studio){return studio.page.evaluate("!document.querySelector('#public-wishbox-toggle').disabled");}
async function wish(studio,id){return (await studio.page.evaluate("window.mischwerk.loadLiveStudioWishes()")).find(w=>w.submissionId===id);}
async function action(studio,id,kind,trackId=null){
  await studio.page.evaluate("(async()=>{await studio.wishes.wishController.refresh();await studio.wishes.wishActions.refresh();})()");
  await studio.page.evaluate(`studio.wishes.wishActions.begin(${JSON.stringify(id)},${JSON.stringify(kind)},${JSON.stringify(trackId)})`);
  await studio.page.evaluate("studio.wishes.wishActions.refresh()");
  await until(()=>studio.page.evaluate("!studio.queue.wishQueue.pending"),"Wunschaktion blieb unbestätigt: "+kind);
}
async function main(){
  const runtimeInfo=await (await fetch(harnessUrl+"/__test-runtime")).json();
  if(process.env.STUDIO_V2_EXPECTED_RUNTIME_HASH)assert.equal(runtimeInfo.codeHash,process.env.STUDIO_V2_EXPECTED_RUNTIME_HASH);
  console.log(`Führender Runtime: ${runtimeInfo.codeHash} (${runtimeInfo.loadedAt})`);
  const fixture=JSON.parse(await fs.readFile(fixturePath,"utf8"));
  assert.match(fixture.project,/^demo-/);
  const source=fixture.accounts.find(a=>a.uid.endsWith("-source")),target=fixture.accounts.find(a=>a.uid.endsWith("-target"));
  assert.ok(source&&target);
  process.env.FIRESTORE_EMULATOR_HOST||="127.0.0.1:18080";
  assert.match(process.env.FIRESTORE_EMULATOR_HOST,/^127\.0\.0\.1:\d+$/);
  const backendRequire=require("node:module").createRequire(path.join(radioProject,"firebase/functions-publish/package.json"));
  const admin=backendRequire("firebase-admin/app");deleteApp=admin.deleteApp;
  adminApp=admin.initializeApp({projectId:fixture.project},"studio-package-"+randomUUID());
  db=backendRequire("firebase-admin/firestore").getFirestore(adminApp);
  assert.equal((await db.doc("studioProtocol/current").get()).data().authority,"studio");
  assert.equal((await db.collection("liveStudioWishes").where("active","==",true).get()).size,0,"Der exklusive Slot beginnt mit leerer Queue");
  work=await fs.mkdtemp(path.join(root,"../../build/live-studio/test-work/studio-v2-"));
  const music=path.join(work,"music"),jingles=path.join(work,"jingles");await fs.mkdir(music);await fs.mkdir(jingles);
  const ffmpeg=path.join(packageDirectory,"resources/audio-engine/ffmpeg/ffmpeg.exe");
  for(const [title,freq,duration,folder] of [["Titel A",440,12,music],["Titel B",660,12,music],["Intro",880,1,jingles],["Outro",1100,1,jingles]]){
    const r=spawnSync(ffmpeg,["-v","error","-f","lavfi","-i",`sine=frequency=${freq}:duration=${duration}`,"-ac","2","-metadata",`title=${title}`,"-metadata","artist=Synthetischer Funktionstest","-y",path.join(folder,title+".mp3")],{windowsHide:true});assert.equal(r.status,0);
  }
  server=net.createServer(socket=>{
    sockets.add(socket);socket.on("error",()=>{});socket.once("close",()=>sockets.delete(socket));
    let header=Buffer.alloc(0),mount=null;
    socket.on("data",chunk=>{
      if(mount){counts.set(mount,(counts.get(mount)||0)+chunk.length);return;}
      header=Buffer.concat([header,chunk]);const end=header.indexOf("\r\n\r\n");if(end<0)return;
      const request=header.subarray(0,end).toString();
      if(request.startsWith("PUT ")){
        mount=request.split(" ")[1];assert.ok(["/dj01","/dj02"].includes(mount));active.set(mount,socket);
        socket.once("close",()=>{if(active.get(mount)===socket)active.delete(mount);});
        socket.write("HTTP/1.1 100 Continue\r\n\r\n");
      }else if(request.startsWith("GET /admin/metadata?")){
        metadata.push(new URL(request.split(" ")[1],"http://localhost").searchParams.get("song"));
        const body="<iceresponse><return>1</return></iceresponse>";
        socket.end(`HTTP/1.1 200 OK\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
      }else socket.end("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n");
    });
  });server.listen(19990,"127.0.0.1");await once(server,"listening");
  for(const account of [source,target]){
    const directory=path.join(work,account.uid);await fs.mkdir(directory);
    const studio=await launchStudio({packageDirectory,directory,account,fixture,music,jingles,harnessUrl});studios.push(studio);
    const catalog=await studio.page.evaluate("window.mischwerk.chooseMusicFolder()");
    const js=await studio.page.evaluate("window.mischwerk.chooseJingleFolder()");
    studio.trackId=catalog.tracks.find(t=>t.title==="Titel A").id;
    studio.introId=js.tracks.find(t=>t.title==="Intro").id;studio.outroId=js.tracks.find(t=>t.title==="Outro").id;
    await studio.page.reload();
    await studio.page.evaluate("window.integrationAudio=[];window.mischwerk.onAudioEvent(e=>integrationAudio.push(e))");
    await until(()=>studio.page.evaluate("document.querySelectorAll('.queue-add-button').length===2"),"Import fehlt im Paket");
    await studio.page.evaluate("document.querySelectorAll('.queue-add-button').forEach(b=>b.click())");
  }
  const [a,b]=studios;
  assert.equal((await b.page.evaluate("window.mischwerk.loadLiveStudioWishes()")).available,false);
  await a.inspector.evaluate(`globalThis.integrationCountdown=${longCountdown}`);
  await prepare(a,"Ätherklänge – gemeinsamer Pakettest");
  await a.page.evaluate("document.querySelector('#broadcast-button').click()");
  console.log(longCountdown?"Zwei echte Pakete bereit; prüfe 83 Sekunden reservierten AutoDJ-Countdown.":"Gezielter Paketlauf nach bereits geprüftem langen Countdown.");
  await until(()=>confirmed(a),"Langer reservierter Sendestart wurde nicht bestätigt",115000);
  const renewals=await a.inspector.evaluate("integrationWire.filter(x=>x.operation==='renewReservation'&&x.status===200).length");
  assert.ok(renewals>=1,"Die Reservierung wird vor dem Sourceaufbau erneut serverseitig geprüft");
  if(longCountdown)assert.ok(renewals>=7,"Echte Reservierungsverlängerungen während des Countdowns");
  await until(()=>a.page.evaluate("integrationAudio.some(e=>e.type==='jingle-ended')"),"Altes Intro fehlt");
  let station=(await db.doc("station/current").get()).data();
  assert.equal(station.moderatorNick,source.nick);assert.equal(station.topic,"Ätherklänge – gemeinsamer Pakettest");
  for(const privateField of ["sessionId","authorityEpoch","uid","ownerUid","targetBindingRevision"])assert.equal(Object.hasOwn(station,privateField),false);
  assert.ok(!metadata.some(text=>text?.includes("Ätherklänge")),"Thema bleibt außerhalb der Stream-Metadaten");
  await fs.mkdir(path.join(root,"../../build/live-studio/validation"),{recursive:true});
  await fs.writeFile(path.join(root,"../../build/live-studio/validation/studio-v2-source.png"),Buffer.from((await a.page.send("Page.captureScreenshot",{format:"png"})).data,"base64"));
  if(latencyOnly){
    const metrics=[],created=[];
    const queueModule=backendRequire('../functions/studio-queue');
    const nativeUserId=randomUUID(),namespace="studio-package-volume-fixture";
    const ownerKey=createHmac("sha256",fixture.hmacKey).update(`mw-owner-v2:${namespace}:${nativeUserId}`,"utf8").digest("hex"),deletion={ownerKey,requestId:randomUUID()};
    volumeCleanup=async()=>{
      for(let attempt=0;attempt<80;attempt++){const r=await nativeFixture(fixture,{ownerDeletions:[deletion]});if(r.deletionReceipts.some(x=>x.requestId===deletion.requestId&&x.applied))break;if(attempt===79)throw Error('Synthetischer Latenzbestand bleibt offen');}
      for(const id of created)if((await queueModule.wishRef(db,id).get()).data()?.active)await action(a,id,"done");
    };
    const prefix=randomUUID(),baseline=Array.from({length:260},(_,i)=>({submissionId:`knuddels:latency-base-${prefix}-${i}`,ownerKey,text:`Synthetischer Bestand Ätherklänge ${i}`,displayName:"Prüfbestand"}));
    for(let offset=0;offset<260;offset+=10){const r=await nativeFixture(fixture,{wishSubmissions:baseline.slice(offset,offset+10)});assert.equal(r.wishReceipts.filter(x=>x.accepted).length,10);}
    await until(()=>a.page.evaluate("document.querySelectorAll('#wishes-list .wish-row').length===260"),'Latenzbestand fehlt',15000);
    await a.page.evaluate("window.latencyUi={last:performance.now(),maxGapMs:0};window.latencyTimer=setInterval(()=>{const t=performance.now();latencyUi.maxGapMs=Math.max(latencyUi.maxGapMs,t-latencyUi.last);latencyUi.last=t;},25)");
    for(const origin of ["web","android","knuddels"]){
      const id=(origin==="knuddels"?"knuddels:latency-":"")+randomUUID(),text="Synthetischer Eingang "+origin+" "+randomUUID();
      created.push(id);const started=Date.now();
      if(origin==="knuddels"){
        const reply=await nativeFixture(fixture,{wishSubmissions:[{submissionId:id,ownerKey,text,displayName:"Synthetischer Eingang"}]});
        assert.ok(reply.wishReceipts.some(r=>r.submissionId===id&&r.accepted));
      }else assert.equal((await post("submitWish",origin==="android"?target:source,{data:{submissionId:id,text,displayName:"Synthetischer Eingang",origin}})).data.accepted,true);
      const answered=Date.now(),snapshot=await queueModule.wishRef(db,id).get();assert.equal(snapshot.exists,true);
      const committed=snapshot.updateTime.toMillis();
      await until(()=>a.page.evaluate(`(()=>{const row=[...document.querySelectorAll('#wishes-list [data-wish-id]')].find(r=>r.dataset.wishId===${JSON.stringify(id)});return !!row&&!row.querySelector('[data-wish-action=accept]')?.disabled&&!!row.querySelector('[data-wish-action=accept]');})()`),"Automatischer Eingang fehlt: "+origin,15000);
      const visible=Date.now();metrics.push({origin,requestToCommitMs:committed-started,requestToResponseMs:answered-started,commitToUsableMs:visible-committed,requestToUsableMs:visible-started});
      console.log(JSON.stringify({sourceLatency:metrics.at(-1)}));
      if(origin==="web")await a.inspector.evaluate("integrationFaults.loseOperation='submit'");
      await action(a,id,"accept");await action(a,id,"prepare");await action(a,id,"done");
    }
    await sleep(5500);
    assert.equal(await a.page.evaluate("document.querySelectorAll('#wishes-list .wish-row').length"),260);
    await a.page.evaluate("window.latencyFirstRow=document.querySelector('#wishes-list .wish-row');window.latencyMutations=0;window.latencyObserver=new MutationObserver(records=>latencyMutations+=records.length);latencyObserver.observe(document.querySelector('#wishes-list'),{childList:true})");
    const before=await a.inspector.evaluate("integrationWire.filter(x=>x.operation==='queuePage').length");await sleep(5500);
    const checks=await a.inspector.evaluate(`integrationWire.filter(x=>x.operation==='queuePage').slice(${before})`);
    assert.ok(checks.length>0,'normaler Hintergrundabgleich läuft');assert.ok(checks.every(x=>x.unchanged===true&&x.items===0&&x.firstPage),'unveränderter 260er-Bestand benötigt keine Zeilen oder Folgeseiten');
    assert.equal(await a.page.evaluate("latencyObserver.disconnect();latencyMutations"),0,'unveränderter Bestand baut das Listen-DOM nicht neu auf');
    assert.equal(await a.page.evaluate("latencyFirstRow===document.querySelector('#wishes-list .wish-row')"),true);
    const maxUiGapMs=await a.page.evaluate("clearInterval(latencyTimer);latencyUi.maxGapMs");assert.ok(maxUiGapMs<1000,'Oberfläche bleibt während des Abgleichs ansprechbar');
    const runtimeAfter=await (await fetch(harnessUrl+"/__test-runtime")).json();assert.equal(runtimeAfter.codeHash,runtimeInfo.codeHash);
    const result={passed:true,normalPollIntervalMs:5000,backgroundWishCount:260,unchangedChecksWithoutRows:checks.length,unchangedListDomPreserved:true,metrics,maxUiTimerGapMs:maxUiGapMs,threeRegularActions:true,lostActionResponseResolved:true,automaticRefreshWithoutManualTrigger:true,
      actualPackagedStudio:true,actualLeadingHandlers:true,actualAuthFirestoreEmulators:true,syntheticSources:true,physicalWebAndroidKnuddelsClients:false,
      backendCodeHash:runtimeInfo.codeHash,productionBroadcast:false};
    await fs.writeFile(path.join(root,"../../build/live-studio/validation/studio-v2-packaged-latency.json"),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
    await volumeCleanup();volumeCleanup=null;return;
  }
  if(volumeOnly){
    const namespace="studio-package-volume-fixture",nativeUserId=randomUUID();
    const ownerKey=createHmac("sha256",fixture.hmacKey).update(`mw-owner-v2:${namespace}:${nativeUserId}`,"utf8").digest("hex");
    const deletion={ownerKey,requestId:randomUUID()};
    volumeCleanup=async()=>{
      for(let attempt=0;attempt<80;attempt++){
        const result=await nativeFixture(fixture,{ownerDeletions:[deletion]});
        if(result.deletionReceipts.some(r=>r.requestId===deletion.requestId&&r.applied))return;
      }
      throw Error("Synthetische Volumenwünsche konnten nicht vollständig bereinigt werden");
    };
    const prefix=randomUUID(),items=Array.from({length:260},(_,i)=>({submissionId:`knuddels:${prefix}-${i}`,ownerKey,
      text:`Ätherklänge Grüße ${i} ${"ä".repeat(240)}`,displayName:"Synthetischer Volumentest"}));
    const bytes=Buffer.byteLength(JSON.stringify(items),"utf8");assert.ok(bytes>100000);
    for(let offset=0;offset<items.length;offset+=10){
      const result=await nativeFixture(fixture,{wishSubmissions:items.slice(offset,offset+10)});
      assert.equal(result.wishReceipts.length,10);assert.ok(result.wishReceipts.every(r=>r.accepted));
    }
    const beforePages=await a.inspector.evaluate("integrationWire.filter(x=>x.operation==='queuePage').length");
    const loaded=await a.page.evaluate("window.mischwerk.loadLiveStudioWishes()");
    assert.deepEqual(loaded.map(w=>[w.submissionId,w.text,w.position]),items.map((w,i)=>[w.submissionId,w.text,i+1]));
    const pages=await a.inspector.evaluate("integrationWire.filter(x=>x.operation==='queuePage').length")-beforePages;
    assert.ok(pages>=6);
    await a.page.evaluate("studio.wishes.wishController.refresh()");
    assert.equal(await a.page.evaluate("document.querySelectorAll('#wishes-list .wish-row').length"),260);
    await action(a,items[0].submissionId,"done");
    const remaining=await a.page.evaluate("window.mischwerk.loadLiveStudioWishes()");
    assert.equal(remaining.length,259);assert.equal(remaining[0].position,1);assert.equal(remaining.at(-1).position,259);
    await volumeCleanup();volumeCleanup=null;
    assert.equal((await a.page.evaluate("window.mischwerk.loadLiveStudioWishes()")).length,0);
    const runtimeAfter=await (await fetch(harnessUrl+"/__test-runtime")).json();assert.equal(runtimeAfter.codeHash,runtimeInfo.codeHash);
    const result={passed:true,actualPackagedStudio:true,actualLeadingHandlers:true,actualAuthFirestoreEmulators:true,
      wishCount:260,serializedBytes:bytes,pages,unicodeAndArrivalOrder:true,positionsAfterFirstRemoval:true,
      syntheticProducerOnly:true,activeQueueAfterCleanup:0,backendCodeHash:runtimeInfo.codeHash,clockOffsetMs:0,productionBroadcast:false};
    await fs.writeFile(path.join(root,"../../build/live-studio/validation/studio-v2-packaged-volume.json"),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result,null,2));return;
  }
  const id1=randomUUID(),id2=randomUUID();
  assert.equal((await post("submitWish",source,{data:{submissionId:id1,text:"Synthetischer Funktionstest - Titel A",displayName:"Prüfhörerin",origin:"web"}})).data.accepted,true);
  assert.equal((await post("submitWish",target,{data:{submissionId:id2,text:"Synthetischer Funktionstest - Titel B",displayName:"Prüfhörer",origin:"android"}})).data.accepted,true);
  await assert.rejects(post("studioWishAction",target,{contractVersion:2,operation:"queuePage",cursor:null}),/permission_denied|session_expired/);
  assert.equal((await b.page.evaluate("window.mischwerk.loadLiveStudioWishes()")).available,false);
  await a.page.evaluate("studio.wishes.wishController.refresh();studio.wishes.wishActions.refresh()");await sleep(150);
  await a.inspector.evaluate("integrationFaults.loseOperation='submit'");
  await action(a,id1,"accept",a.trackId);
  assert.equal(await a.page.evaluate(`studio.queue.wishQueue.hasWish(${JSON.stringify(id1)})`),true);
  const before=await a.page.evaluate("studio.queue.wishQueue.snapshot().handledRequestIds.length");
  await a.page.evaluate("studio.wishes.wishActions.refresh()");
  assert.equal(await a.page.evaluate("studio.queue.wishQueue.snapshot().handledRequestIds.length"),before);
  await action(a,id1,"prepare");await action(a,id1,"done");
  await action(a,id2,"accept");await action(a,id2,"prepare");await action(a,id2,"done");
  assert.equal((await a.page.evaluate("window.mischwerk.loadLiveStudioWishes()")).length,0);
  console.log("Drei reguläre Firebase-Aktionen und verlorene Commitantwort im Paket bestätigt.");
  const legacyPath=path.join(radioProject,"firebase/test-support/studio-v2-legacy-action.json");
  const originalLegacy=JSON.parse(await fs.readFile(legacyPath,"utf8"));
  const legacy=structuredClone(originalLegacy);
  const activeLegacyPath=path.join(work,"active-legacy-action.json");
  legacy.requestId=randomUUID();legacy.submissionId="knuddels:legacy-"+randomUUID();
  legacy.commandId=require("node:crypto").createHash("sha256").update(legacy.uid+":"+legacy.requestId).digest("hex");
  Object.assign(legacy.pending.input,{requestId:legacy.requestId,submissionId:legacy.submissionId});
  Object.assign(legacy.command,{requestId:legacy.requestId,submissionId:legacy.submissionId});
  legacy.wish.submissionId=legacy.submissionId;
  await fs.writeFile(activeLegacyPath,JSON.stringify(legacy));
  const migrationTool=path.join(radioProject,"tools/studio-v2-migration.cjs");
  const installed=spawnSync(process.execPath,[migrationTool,"legacyReceipt","synthetic-legacy-action",activeLegacyPath,"--apply-local"],{
    windowsHide:true,encoding:"utf8",env:{...process.env,GCLOUD_PROJECT:fixture.project,FIREBASE_AUTH_EMULATOR_HOST:process.env.FIREBASE_AUTH_EMULATOR_HOST||"127.0.0.1:19099"}});
  assert.equal(installed.status,0,installed.stderr);
  const submittedBefore=await a.inspector.evaluate("integrationWire.filter(x=>x.operation==='submit').length");
  // Gespeichertes Altjournal über den regulären Speicher- und Ladeweg des Studios einspielen.
  await a.page.evaluate(`(async(pending)=>{const [ids,state]=await Promise.all([window.mischwerk.loadQueue(),window.mischwerk.loadWishQueueState()]);await window.mischwerk.saveQueue(ids,{...state,pendingAction:pending});await studio.library.restoreCollections();await studio.wishes.wishActions.refresh();})(${JSON.stringify({...legacy.pending,trackId:a.trackId})})`);
  assert.equal(await a.page.evaluate(`studio.queue.wishQueue.hasWish(${JSON.stringify(legacy.submissionId)})`),true);
  await a.page.evaluate("studio.wishes.wishActions.refresh()");
  assert.equal(await a.inspector.evaluate("integrationWire.filter(x=>x.operation==='submit').length"),submittedBefore,"Alter Auftrag wird ausschließlich aus migriertem Beleg wiederaufgenommen");
  await action(a,legacy.submissionId,"done");
  await a.inspector.evaluate("integrationFaults.loseOperation='setTopic'");
  await a.page.evaluate("window.mischwerk.setBroadcastTopic('Bestätigte Änderung').catch(()=>{})");
  assert.equal((await a.page.evaluate("window.mischwerk.getBroadcastControl()")).topic,"Bestätigte Änderung");
  await a.page.evaluate("window.mischwerk.setBroadcastWishbox(false)");
  assert.equal((await db.doc("station/current").get()).data().wishboxOpen,false);
  await b.inspector.evaluate("integrationFaults.loseOperation='handoverTransfer'");
  await a.page.evaluate("document.querySelector('#dj-handover-button').click()");
  await until(()=>a.page.evaluate("!document.querySelector('#dj-handover-recipient').disabled"),"DJ-Auswahl fehlt");
  await a.page.evaluate(`(()=>{const s=document.querySelector('#dj-handover-recipient');s.value=${JSON.stringify(target.uid)};s.dispatchEvent(new Event('change'));document.querySelector('#dj-handover-offer').click()})()`);
  await until(async()=>{await b.page.evaluate("studio.show.djHandover.refresh()");return b.page.evaluate("!document.querySelector('#dj-handover-accept').hidden");},"Angebot erreicht zweites Paket nicht");
  await editTopic(b,"Übernahme – Grüße");
  await b.page.evaluate("document.querySelector('#dj-handover-accept').click()");
  await until(()=>b.page.evaluate("document.querySelector('#broadcast-start-dialog').open"),"Zielthema kann nicht vorbereitet werden");
  await b.page.evaluate(`document.querySelector('#show-intro').value=${JSON.stringify(b.introId)};document.querySelector('#show-outro').value=${JSON.stringify(b.outroId)};document.querySelector('#broadcast-start-dialog button[value="start"]').click()`);
  await until(()=>b.inspector.evaluate("integrationFaults.holdStatus===true"),"Transferantwortverlust wurde nicht erreicht");
  assert.equal(await b.inspector.evaluate(runtimeExpression("runtime.audio.broadcastSession.muted")),true);
  assert.equal(await b.page.evaluate("integrationAudio.filter(e=>e.type==='jingle-ended').length"),0);
  assert.equal(active.has("/dj01"),false,"Alte Source ist vor Transfer getrennt");
  await b.inspector.evaluate("integrationFaults.holdStatus=false;integrationFaults.releaseStatus?.()");
  await until(()=>b.page.evaluate("integrationAudio.filter(e=>e.type==='jingle-ended').length===1"),"Bestätigter Transfer gibt neues Intro nicht frei");
  station=(await db.doc("station/current").get()).data();assert.equal(station.moderatorNick,target.nick);assert.equal(station.topic,"Übernahme – Grüße");assert.equal(station.wishboxOpen,true);
  await sleep(1500);assert.equal(await b.page.evaluate("integrationAudio.filter(e=>e.type==='jingle-ended').length"),1);
  await fs.writeFile(path.join(root,"../../build/live-studio/validation/studio-v2-target.png"),Buffer.from((await b.page.send("Page.captureScreenshot",{format:"png"})).data,"base64"));
  console.log("Stumme Übergabe und genau ein Intro nach geklärtem Transfer bestätigt.");
  const audioBefore=counts.get("/dj02")||0;
  await b.inspector.evaluate("integrationFaults.offline=true");
  await sleep(46000);
  assert.equal(await confirmed(b),false);
  assert.ok((counts.get("/dj02")||0)>audioBefore+100000,"Audio läuft trotz Cloudausfall weiter, auch bei leerer Warteschlange");
  await assert.rejects(post("submitWish",source,{data:{submissionId:randomUUID(),text:"Prüfung nach Ablauf"}}),/failed-precondition|closed/);
  await a.inspector.evaluate("integrationCountdown=false");await prepare(a,"Ausdrücklich neu reserviert",false);
  await a.page.evaluate("document.querySelector('#broadcast-button').click()");await until(()=>confirmed(a),"Anderer DJ kann nach Ablauf nicht neu reservieren");
  await b.inspector.evaluate("integrationFaults.offline=false");await b.page.evaluate("window.mischwerk.stopBroadcast()");
  assert.equal((await db.doc("station/current").get()).data().moderatorNick,source.nick,"Altes Ende entzieht neue Verantwortung nicht");
  active.get("/dj01").write("HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n");
  await until(()=>a.page.evaluate("document.querySelector('#station-state-label').textContent==='FEHLER'"),"Späte Ablehnung nach 100 Continue fehlt");
  await until(async()=>!(await db.doc("station/current").get()).data().onAir,"Sourceverlust sperrt öffentliche Anzeige nicht");
  await a.page.evaluate("window.mischwerk.stopBroadcast()");
  const runtimeAfter=await (await fetch(harnessUrl+"/__test-runtime")).json();
  assert.equal(runtimeAfter.codeHash,runtimeInfo.codeHash,"Führender Runtime blieb während der Abnahme unverändert");
  const result={passed:true,actualPackagedStudios:2,actualAuthFirestoreEmulators:true,actualLeadingHandlers:true,
    realPcmFfmpegSource:true,continueThenLateRejection:true,reservationCountdownSeconds:longCountdown?83:0,renewals,
    threeRegularWishActions:true,lostWishCommitResponse:true,migratedNativeReceiptRestoredWithoutSubmit:true,inactiveDjCannotReadForeignQueue:true,
    backendCodeHash:runtimeInfo.codeHash,backendLoadedAt:runtimeInfo.loadedAt,
    topicOutsideStreamMetadata:true,atomicHandoverBeforeIntro:true,
    lostTransferResponseStaysMuted:true,introExactlyOnce:true,cloudOutageDoesNotStopAudio:true,expiry45Seconds:true,
    explicitOtherDjReacquisition:true,oldSessionCannotEndNew:true,reservationRecheckedBeforeSource:true,clockOffsetMs:0,productionBroadcast:false};
  await fs.mkdir(path.join(root,"../../build/live-studio/validation"),{recursive:true});
  await fs.writeFile(path.join(root,`../../build/live-studio/validation/studio-v2-packaged-integration${longCountdown?"":"-quick"}.json`),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}
main().catch(async error=>{
  console.error(error.stack);process.exitCode=1;
  for(const s of studios)try{console.error(await s.page.evaluate("({auth:document.querySelector('#auth-gate-status').textContent,send:document.querySelector('#broadcast-status').textContent,public:document.querySelector('#public-broadcast-status').textContent})"));}catch{}
}).finally(async()=>{
  if(volumeCleanup)try{await volumeCleanup();}catch(error){console.error(error.message);process.exitCode=1;}
  for(const s of studios){try{await s.inspector.evaluate("integrationFaults.offline=false;integrationFaults.holdStatus=false;integrationFaults.releaseStatus?.()");await s.page.evaluate("window.mischwerk.stopBroadcast()");}catch{}await s.close();}
  for(const socket of sockets)socket.destroy();server?.close();await sleep(100);
  if(db)try{
    const session=(await db.doc("studioBroadcast/current").get()).data();
    const activeQueue=(await db.collection("liveStudioWishes").where("active","==",true).get()).size;
    const clockRead=Date.now();
    const clockResult=await (await fetch(harnessUrl+"/__test-clock",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({advanceMs:0})})).json();
    const clockSkewMs=clockResult.now-clockRead;
    const stopped=studios.every(s=>s.child.exitCode!==null||s.child.signalCode!==null);
    const report={checkedAt:new Date().toISOString(),studioProcessesStopped:stopped,sourceSockets:active.size,
      broadcastState:session?.state,activeQueue,clockSkewMs,clockOffsetChanged:false};
    await fs.writeFile(path.join(root,"../../build/live-studio/validation/studio-v2-slot-end.json"),JSON.stringify(report,null,2));
    assert.equal(stopped,true);assert.equal(active.size,0);assert.equal(activeQueue,0);
    assert.ok(["ended","expired"].includes(session?.state));assert.ok(Math.abs(clockSkewMs)<1000);
  }catch(error){console.error("Slotabschluss:",error.message);process.exitCode=1;}
  await db?.terminate();if(adminApp)await deleteApp(adminApp);
});
