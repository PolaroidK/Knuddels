"use strict";
// Der echte Paketprozess verwendet die tatsächlichen Bibliotheks- und Audio-Handler.
// Dialog, Cloud-Antworten und Mikrofonvorbereitung werden für den isolierten Test ersetzt.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const net = require("node:net");
const { spawn, spawnSync } = require("node:child_process");
const { once } = require("node:events");
const root = path.resolve(__dirname, "../..");
const appRoot = path.resolve(process.argv[2] || path.join(root, "../../build/live-studio/electron/acceptance/win-unpacked"));
const soakSeconds = Number(process.argv.find(arg=>arg.startsWith('--soak-seconds='))?.split('=')[1] || 0);
const genreReference = process.argv.find(arg=>arg.startsWith('--genre-reference='))?.slice('--genre-reference='.length);
const genreReferenceOnly = process.argv.includes('--genre-reference-only');
assert.ok(!genreReferenceOnly || genreReference, 'Die gezielte Empfangsprüfung benötigt eine echte Referenzdatei.');
assert.ok(Number.isInteger(soakSeconds) && soakSeconds >= 0 && soakSeconds <= 900, 'Probelauf muss zwischen 0 und 900 Sekunden liegen');
const { Cdp, endpoint, freePort, until, sleep } = require("./cdp-test-client.cjs");
let child, inspector, page, server;
const sockets = new Set();
const captured = [];
let capturedBytes = 0;
const recordAudio = chunk => { captured.push(chunk); capturedBytes += chunk.length; };
let music, jingles, work;
async function verifyReceivedGenres() {
  const source = path.resolve(genreReference);
  const allowed = path.resolve(root, '../../build/musikredaktion') + path.sep;
  assert.ok(source.startsWith(allowed), 'Die Empfangsreferenz muss aus dem isolierten Redaktionsprüfbereich stammen.');
  const bytes = await fs.readFile(source);
  const fingerprint = value => require('node:crypto').createHash('sha256').update(value).digest('hex');
  const copied = path.join(music, 'Empfangene Genres.mp3');
  await fs.writeFile(copied, bytes);
  const expected = ['Dream Pop', 'Nü Jazz / Ätherklänge'];
  const received = await until(async()=>page.evaluate(`(()=>{const track=[...studio.library.tracks.values()].find(track=>JSON.stringify(track.genres)===${JSON.stringify(JSON.stringify(expected))});return track||null})()`), 'Empfangene Mehrfachgenres werden vom Paketordnerwächter nicht übernommen');
  const select = async value => {
    await page.evaluate(`(()=>{document.querySelector('#settings-close').click();const filter=document.querySelector('#genre-filter');filter.value=${JSON.stringify(value)};filter.dispatchEvent(new Event('change'))})()`);
    assert.equal(await page.evaluate('document.querySelector("#genre-filter").value'), value);
    await until(()=>page.evaluate(`Boolean(document.querySelector('[data-preview-id="'+${JSON.stringify(received.id)}+'"]'))`), 'Genre-Filter zeigt die tatsächliche empfangene Zeile nicht');
  };
  for (const value of expected) {
    await select(value);
    await page.evaluate(`(()=>{studio.playlists.openPlaylistDialog();document.querySelector('#playlist-name').value=${JSON.stringify('Empfangen: ')}+${JSON.stringify(value)};const input=document.querySelector('#playlist-genre-value');input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('input'));document.querySelector('#playlist-form').requestSubmit()})()`);
    await until(()=>page.evaluate("!document.querySelector('#playlist-dialog').open"), 'Empfangene Genres lassen sich nicht als Playlist speichern');
    const saved = await page.evaluate(`window.mischwerk.loadPlaylists().then(items=>items.find(item=>item.name===${JSON.stringify('Empfangen: '+value)}))`);
    assert.equal(saved.value, value);
    assert.equal(await page.evaluate(`studio.playlists.playlistTracks(${JSON.stringify(saved)}).some(track=>track.id===${JSON.stringify(received.id)})`), true);
  }
  await page.reload();
  await until(()=>page.evaluate(`Boolean(studio.library.tracks.get(${JSON.stringify(received.id)}))`), 'Empfangsdatei fehlt nach lokalem Cache-Neustart');
  assert.deepEqual(await page.evaluate(`studio.library.tracks.get(${JSON.stringify(received.id)}).genres`), expected);
  await page.evaluate("document.querySelector('#settings-close').click()");
  const screenshot = await page.send('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.join(root, '../../build/live-studio/validation/open-genres-received.png'), Buffer.from(screenshot.data, 'base64'));
  assert.deepEqual(await fs.readFile(source), bytes, 'Studio verändert die empfangene Quelldatei nicht');
  assert.deepEqual(await fs.readFile(copied), bytes, 'Studio verändert auch die isolierte Lesekopie nicht');
  const producer = path.resolve(path.dirname(source), '../producer-proof.json');
  const producerBytes = await fs.readFile(producer);
  const report = { passed: true, actualPackagedStudio: true, realCSharpRecipient: true, source, sourceSha256: fingerprint(bytes), producerProof: producer, producerProofSha256: fingerprint(producerBytes), genres: expected, actualFolderWatcher: true, bothGenreFilters: true, bothGenrePlaylists: true, cacheReload: true, stableTrackId: received.id, sourceAndCopyUnchanged: true, personalMusicUsed: false };
  await fs.writeFile(path.join(root, '../../build/live-studio/validation/open-genres-producer-proof.json'), producerBytes);
  await fs.writeFile(path.join(root, '../../build/live-studio/validation/open-genres-received-results.json'), JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
async function main() {
  await require("./verify-runtime-resources.cjs").verifyRuntimeResources(path.join(appRoot, "resources"));
  await fs.mkdir(path.join(root, "../../build/live-studio/test-work"), {recursive:true});
  work = await fs.mkdtemp(path.join(root, "../../build/live-studio/test-work/packaged-"));
  music = path.join(work, "music"); jingles = path.join(work, "jingles");
  await fs.mkdir(music); await fs.mkdir(jingles);
  const ffmpeg = path.join(appRoot, "resources/audio-engine/ffmpeg/ffmpeg.exe");
  for (const [name, frequency, duration, folder] of [["Titel A",440,12,music],["Titel B",660,12,music],["Intro",880,1,jingles],["Outro",1100,1,jingles]]) {
    const made=spawnSync(ffmpeg,["-v","error","-f","lavfi","-i",`sine=frequency=${frequency}:duration=${duration}`,"-ac","2","-metadata",`title=${name}`,"-metadata","artist=Synthetischer Funktionstest","-metadata",`genre=${name === 'Titel A' ? 'Dream Pop' : 'Nü Jazz / Ätherklänge'}`,"-y",path.join(folder, name+".mp3")],{windowsHide:true});
    assert.equal(made.status, 0, made.stderr?.toString());
  }
  const rampFile=path.join(music,'Titel A.mp3');
  const ramp={...require('../../../contracts/ramp-v1.examples.json')[5].payload,
    audioSha256:await require('../src/ramp-metadata').audioIdentity(rampFile),
    durationMs:12000,analyzedUntilMs:12000,rampMs:6000};
  await require('./ramp-test-fixture.cjs').appendRampFixture(rampFile,ramp);
  const inspectorPort=await freePort(), pagePort=await freePort();
  let stderr="";
  child=spawn(path.join(appRoot,"MischWerk Live Studio.exe"),[`--user-data-dir=${path.join(work,"profile")}`,`--inspect-brk=127.0.0.1:${inspectorPort}`,`--remote-debugging-port=${pagePort}`,"--remote-debugging-address=127.0.0.1","--disable-gpu"],{windowsHide:true,stdio:["ignore","pipe","pipe"]});
  child.stderr.on("data", b => {stderr+=b.toString();});
  const target=await endpoint(inspectorPort, t=>Boolean(t.webSocketDebuggerUrl));
  inspector=await Cdp.connect(target.webSocketDebuggerUrl);
  await inspector.send("Runtime.enable");
  await inspector.send("Debugger.enable");
  await inspector.send("Debugger.setBreakpointByUrl",{lineNumber:0,urlRegex:"app\\.asar[/\\\\]src[/\\\\]main\\.js$"});
  await inspector.send("Runtime.runIfWaitingForDebugger");
  let frame;
  while (!frame) {
    const paused=await until(()=>inspector.paused.shift(),"App-Einstieg nicht angehalten");
    frame=paused.callFrames.find(f=>/app\.asar[/\\]src[/\\]main\.js$/.test(inspector.scripts.get(f.location.scriptId)||f.url));
    if(!frame) await inspector.send("Debugger.resume");
  }
  // Moduleinjektion erfolgt vor dem unveränderten Einstieg der App.
  const bootstrap=`(() => {
    const electron = require('electron');
    globalThis.acceptanceQueueEvents = [];
    globalThis.acceptanceWishes = [
      {submissionId:'package-existing',state:'queued',position:1,text:'Synthetischer Funktionstest - Titel A',sourceUpdatedAt:1},
      {submissionId:'package-missing',state:'queued',position:2,text:'Synthetischer Funktionstest - Ergänzung',sourceUpdatedAt:1}
    ];
    process.execArgv = process.execArgv.filter(arg => !arg.startsWith('--inspect'));
    const Original = electron.BrowserWindow;
    const HiddenWindow = new Proxy(Original,{construct(target,[options]) { return new target({...options,show:false,webPreferences:{...options.webPreferences,offscreen:true}}); }});
    const workers = require('node:worker_threads');
    const TestWorker = new Proxy(workers.Worker,{construct(target,[file,options]) { return new target(file,{...options,execArgv:[]}); }});
    const Module = require('node:module'), originalLoad = Module._load;
    const contractIdentity={uid:'isolated-package-test'};
    globalThis.acceptanceContractRequests=[];
    const contractRequest=originalLoad.call(Module,'./firebase-request',module).createFirebaseRequest(async(url,options)=>{
      const body=JSON.parse(options.body);acceptanceContractRequests.push({endpoint:url.split('/').at(-1),body});
      if(url.endsWith('/studioBroadcastAction'))return {ok:false,status:404,json:async()=>({})};
      // Belegter älterer Vertrag: die zusätzliche contractVersion wird zurückgewiesen.
      return {ok:false,status:400,json:async()=>({error:{code:'invalid_request'}})};
    });
    const contractClient=originalLoad.call(Module,'./firebase-studio-client',module).createFirebaseStudioClient({
      projectId:'demo-package-contract',requestJson:contractRequest,getIdToken:async()=>'synthetic',getSessionIdentity:()=>contractIdentity});
    Module._load = function(name,...args) {
      if(name === 'electron') return {...electron,BrowserWindow:HiddenWindow};
      if(name === 'node:worker_threads') return {...workers,Worker:TestWorker};
      const loaded = originalLoad.call(this,name,...args);
      // Nur die entfernte Freigabe wird im isolierten Pakettest simuliert.
      // Verweigerung und Sendestart vor Geheimniszugriff prüft test-dj-permissions.js.
      if(name === './firebase-profile-client') return {...loaded,createFirebaseProfileClient:options=>{
        const client=loaded.createFirebaseProfileClient(options);
        return {...client,requireDjPermission:async()=>({allowed:true}),
          getIdentity:()=>globalThis.acceptanceContractProbe?contractIdentity:client.getIdentity(),
          loadDjAccessBinding:()=>globalThis.acceptanceContractProbe?Promise.resolve(globalThis.acceptanceContractBinding):client.loadDjAccessBinding(),
          studioBroadcastRequest:input=>globalThis.acceptanceContractProbe?contractClient.studioBroadcastRequest(input):client.studioBroadcastRequest(input),
          studioWishRequestV2:input=>globalThis.acceptanceContractProbe?contractClient.studioWishRequestV2(input):client.studioWishRequestV2(input)};
      }};
      if(name === './auto-dj-start') return {...loaded,
        usesAutoDjStart:server=>server.host==='127.0.0.1',
        waitForAutoDjEnd:options=>{
          const now=()=>performance.now()+(globalThis.acceptanceAutoDjClockOffset||0);
          const deadline=now()+83000;
          return loaded.waitForAutoDjEnd({...options,now,readStatus:async()=>{
            if(globalThis.acceptanceAutoDjRetry && !globalThis.acceptanceAutoDjRetried) {
              globalThis.acceptanceAutoDjRetried=true;
              throw Object.assign(new Error('Synthetisch veralteter AutoDJ-Status'),{retryableAutoDjStatus:true});
            }
            if(globalThis.acceptanceAutoDjReleased) {
              globalThis.acceptanceAutoDjNextDeadline ||= now()+2000;
              return {key:'package-autodj-next',title:'Synthetischer AutoDJ-Folgetitel',deadline:globalThis.acceptanceAutoDjNextDeadline};
            }
            return {key:'package-autodj',title:'Synthetischer AutoDJ-Titel',deadline};
          }});
        }};
      return loaded;
    };
    electron.dialog.showOpenDialog = async options => ({canceled:false,filePaths:[options.title.startsWith('Musik') ? ${JSON.stringify(music)} : ${JSON.stringify(jingles)}]});
    // Ein Abnahmelauf soll kein physisches Mikrofon öffnen. Alle Musik-,
    // Bibliotheks-, Profil- und Sendeaufrufe verwenden die echten Handler.
    const register = electron.ipcMain.handle.bind(electron.ipcMain);
    electron.ipcMain.handle = (channel,handler) => register(channel,async(event,request,...additional) => {
      if(channel === 'audio:command' && request?.action === 'microphone-prepare' && !globalThis.acceptanceMicrophoneRecovered)
        return {mischwerkUserError:'Das Mikrofon konnte nicht gestartet werden. Prüfe die Windows-Mikrofonberechtigung und das ausgewählte Gerät.'};
      if(channel === 'audio:command' && ['microphone-start','microphone-prepare'].includes(request?.action)) return {prepared:false,playing:false};
      if(channel === 'audio:command' && request?.action === 'microphone-devices') return {devices:[]};
      if(channel === 'cloud:status') return {configured:true,signedIn:true,uid:'isolated-package-test',email:'test@example.invalid',displayName:'Paketprüfung',cloudEncryptionReady:true};
      if(channel === 'cloud:load-profile') return {preferences:{theme:'blue',mode:'dark',crossfadeSeconds:3},queueRestored:false,unmatchedQueueCount:1};
      if(channel === 'cloud:save-profile') return {saved:true};
      if(channel === 'cloud:load-dj-handover') return null;
      if(channel === 'cloud:list-dj-accounts') {
        await new Promise(resolve=>setTimeout(resolve,300));
        return [{uid:'isolated-package-test',username:'Eigenes Konto'},{uid:'synthetic-peer',username:'DJ Abendklang'}];
      }
      if(channel === 'cloud:studio-wish-status'&&!globalThis.acceptanceContractProbe) return {available:!!globalThis.acceptanceWishControlEnabled,
        commands:(request || []).map(id=>(globalThis.acceptanceWishCommands || []).find(item=>item.requestId===id)).filter(Boolean),serverTime:Date.now()};
      if(channel === 'cloud:studio-wish-submit'&&!globalThis.acceptanceContractProbe) {
        const receipt={requestId:request.requestId,submissionId:request.submissionId,action:request.action,state:'pending',reason:null};
        (globalThis.acceptanceWishCommands ||= []).push(receipt);return receipt;
      }
      if(channel === 'cloud:load-live-studio-wishes'&&!globalThis.acceptanceContractProbe) {
        if(globalThis.acceptanceWishFailure) throw new Error('Isolierter Wunschabruf nicht erreichbar.');
        return structuredClone(globalThis.acceptanceWishes);
      }
      const result = await handler(event,request,...additional);
      if (channel === 'queue:save') {
        globalThis.acceptanceQueueEvents.push({requested:request,result});
        globalThis.acceptanceQueueEvents = globalThis.acceptanceQueueEvents.slice(-10);
      }
      return result;
    });
    return {injected:true};
  })()`;
  const injected=await inspector.send("Debugger.evaluateOnCallFrame",{callFrameId:frame.callFrameId,expression:bootstrap,returnByValue:true});
  assert.equal(injected.result?.value?.injected,true,JSON.stringify(injected));
  await inspector.send("Debugger.setBreakpointsActive",{active:false});
  await inspector.send("Debugger.resume");
  await inspector.send("Debugger.disable");
  console.log('Paketprozess gestartet.');
  const uiTarget=await endpoint(pagePort, t=>t.type==="page" && t.url.endsWith("/src/index.html"));
  page=await Cdp.connect(uiTarget.webSocketDebuggerUrl);
  await page.send("Runtime.enable");
  await until(()=>page.evaluate("Boolean(window.mischwerk && document.querySelector('#broadcast-button'))"),"App-Oberfläche nicht bereit");
  await until(()=>page.evaluate("document.querySelector('#auth-gate').hidden && !document.querySelector('#app-shell').inert && /Mikrofon konnte nicht gestartet/.test(document.querySelector('#microphone-device-status').textContent)"),'Anmeldung im Programmpaket wird durch fehlendes Mikrofon blockiert');
  assert.doesNotMatch(await page.evaluate("document.querySelector('#microphone-device-status').textContent"),/Error invoking|Error:/);
  await inspector.evaluate('globalThis.acceptanceMicrophoneRecovered = true');
  await page.evaluate("document.querySelector('#settings-close').click(); document.querySelector('#account-chip').click()");
  await until(()=>page.evaluate("document.querySelector('#account-menu').matches(':popover-open')"),'Kontomenü öffnet im installierbaren Paket nicht');
  assert.equal(await page.evaluate("document.querySelector('#account-chip').disabled"),false,'auch ein Konto mit einteiligem Namen kann das Menü öffnen');
  await page.evaluate("document.querySelector('#account-settings-open').click()");
  assert.equal(await page.evaluate("document.querySelector('#account-dialog').open && !document.querySelector('#cloud-name-form').hidden"),true);
  await page.evaluate("document.querySelector('#account-close').click()");
  for (const event of require('../tests/microphone-hotkeys.json').filter(item => ['VK_DE','VK_A2','VK_BB'].includes(item.hotkey))) {
    await page.evaluate("document.querySelector('#microphone-settings').click()");
    await until(()=>page.evaluate("document.querySelector('#microphone-device').options.length >= 2 && !document.querySelector('#microphone-settings-status').textContent.includes('werden geladen')"),'Mikrofoneinstellungen im Paket wurden nicht geladen');
    await page.evaluate("document.querySelector('#microphone-tab-talk').click();document.querySelector('#microphone-hotkey-record').click()");
    for (const type of ['rawKeyDown','keyUp']) await page.send('Input.dispatchKeyEvent', {
      type, key:event.key, code:event.code, windowsVirtualKeyCode:event.keyCode,
      nativeVirtualKeyCode:event.nativeKey || event.keyCode, modifiers:event.ctrlKey ? 2 : 0,
    });
    await page.evaluate("document.querySelector('#microphone-device').value='';document.querySelector('#microphone-settings-form').requestSubmit()");
    await until(()=>page.evaluate("!document.querySelector('#settings-dialog').open"),'Sprechtaste im Paket wurde nicht gespeichert');
    assert.equal((await page.evaluate('window.mischwerk.getMicrophoneSettings()')).hotkey,event.hotkey,'Paket speichert '+event.key);
  }
  const initial=await page.evaluate("window.mischwerk.getServerSettings()");
  console.log('Erststart mit öffentlichen Servergrunddaten geprüft.');
  const defaults=JSON.parse(await fs.readFile(path.join(appRoot,"resources/server-default.json"),"utf8"));
  const preset=initial.profiles.find(p=>p.id==="default");
  for (const key of ["host","port","tls","bitrateKbps"]) assert.equal(preset[key],defaults[key],`Servergrunddaten ${key}`);
  assert.equal(preset.username,""); assert.equal(preset.mountpoint,""); assert.equal(preset.hasPassword,false);
  const catalog=await page.evaluate("window.mischwerk.chooseMusicFolder()");
  const jinglesCatalog=await page.evaluate("window.mischwerk.chooseJingleFolder()");
  assert.equal(catalog.tracks.length,2,JSON.stringify(catalog)); assert.equal(jinglesCatalog.tracks.length,2);
  assert.equal(catalog.tracks.find(track=>track.title==='Titel A').ramp?.rampMs,6000,'wirklicher Paketworker liest und prüft den aufnahmegebundenen Ramp-Tag');
  assert.deepEqual(catalog.tracks.find(track=>track.title==='Titel A').genres,['Dream Pop']);
  assert.deepEqual(catalog.tracks.find(track=>track.title==='Titel B').genres,['Nü Jazz / Ätherklänge']);
  console.log('Echte Bibliothek mit synthetischen Titeln und geprüftem Ramp-Tag eingelesen.');
  await page.evaluate("document.querySelector('#settings-close').click()");
  // Oberfläche lädt dieselbe echte Bibliothek erneut und rendert deren Aktionen.
  await page.reload();
  await until(()=>page.evaluate("document.querySelectorAll('.queue-add-button').length >= 2"),"Importierte Titel nicht sichtbar");
  assert.deepEqual(await page.evaluate("[...studio.library.tracks.values()].find(track=>track.title==='Titel A').genres"),['Dream Pop'],'Genre bleibt nach Bibliotheks-/Cache-Neustart erhalten');
  await page.evaluate("(()=>{document.querySelector('#settings-close').click();const filter=document.querySelector('#genre-filter');filter.value='Dream Pop';filter.dispatchEvent(new Event('change'))})()");
  await until(()=>page.evaluate("document.querySelectorAll('.queue-add-button').length===1"),'Dream-Pop-Filter verwendet den tatsächlichen Genre-Tag nicht');
  await page.evaluate("(()=>{const filter=document.querySelector('#genre-filter');filter.value='';filter.dispatchEvent(new Event('change'));studio.playlists.openPlaylistDialog();document.querySelector('#playlist-name').value='Freies Genre';const input=document.querySelector('#playlist-genre-value');input.value='Dream Pop';input.dispatchEvent(new Event('input'));document.querySelector('#playlist-form').requestSubmit()})()");
  await until(()=>page.evaluate("!document.querySelector('#playlist-dialog').open"),'freie Genre-Playlist wird nicht über die Oberfläche gespeichert');
  const genrePlaylist=await page.evaluate("window.mischwerk.loadPlaylists().then(items=>items.find(item=>item.name==='Freies Genre'))");
  assert.equal(genrePlaylist?.value,'Dream Pop');
  assert.equal(await page.evaluate(`studio.playlists.playlistTracks(${JSON.stringify(genrePlaylist)}).length`),1,'die echte Genre-Playlist ordnet den passenden Titel zu');
  if (genreReferenceOnly) { await verifyReceivedGenres(); return; }
  await until(()=>page.evaluate("document.querySelectorAll('#wishes-list [data-wish-id]').length===2 && document.querySelectorAll('#missing-wishes-list [data-wish-id]').length===1"),'Wünsche werden im wirklichen Programmpaket nicht mit der Bibliothek abgeglichen');
  await page.evaluate("document.querySelector('#settings-close').click(); document.querySelector('.queue-add-button').click()");
  assert.equal(await page.evaluate('studio.queue.queue.length'),1,'Bibliotheksaktion übernimmt genau einen Titel');
  await until(async()=> (await page.evaluate("window.mischwerk.loadQueue()")).length===1,"UI-Warteschlange nicht gespeichert");
  await page.evaluate("document.querySelector('.deck-load-a').click()");
  await sleep(1000);
  assert.equal(await page.evaluate("document.querySelector('#deck-a-ramp output').textContent"),'0:06,0','Ramp erscheint im wirklichen Paket ohne externen Datenabruf');
  await page.evaluate("document.querySelector('#deck-a-play').click()");
  await until(()=>page.evaluate("document.querySelector('#deck-a-play').getAttribute('aria-label') === 'Wiedergabe pausieren'"),"Deck A startet nicht");
  await until(()=>page.evaluate("document.querySelector('#deck-a-elapsed').textContent !== '0:00' && document.querySelector('#deck-a-elapsed').textContent !== '--:--'"),"Deck-Zeit läuft nicht weiter");
  await page.evaluate("document.querySelector('#deck-a-play').click()");
  await until(()=>page.evaluate("document.querySelector('#deck-a-play').getAttribute('aria-label') === 'Wiedergabe starten'"),"Deck A pausiert nicht");
  await sleep(300);
  const pausedRamp=await page.evaluate("document.querySelector('#deck-a-ramp output').textContent");
  await sleep(200);assert.equal(await page.evaluate("document.querySelector('#deck-a-ramp output').textContent"),pausedRamp,'der echte native Pausezustand hält die Ramp an');
  await page.evaluate("(()=>{const seek=document.querySelector('#deck-a-seek');seek.value='600';seek.dispatchEvent(new Event('change'));})()");
  await until(()=>page.evaluate("document.querySelector('#deck-a-ramp output').textContent==='0:00,0'"),'native Seekposition aktualisiert die Paket-Ramp nicht');
  await page.evaluate("(()=>{const seek=document.querySelector('#deck-a-seek');seek.value='0';seek.dispatchEvent(new Event('change'));})()");
  await until(()=>page.evaluate("document.querySelector('#deck-a-ramp output').textContent==='0:06,0'"),'erneuter Dateianfang setzt die Paket-Ramp nicht zurück');
  const playlist=await page.evaluate(`window.mischwerk.createPlaylist({name:'Paketprüfung',type:'manual',trackIds:${JSON.stringify(catalog.tracks.map(t=>t.id))}})`);
  assert.ok(JSON.stringify(playlist).includes("Paketprüfung"));
  console.log('UI-Warteschlange, Deck und Playlist geprüft.');
  assert.match(await page.evaluate("document.querySelector('#wishes-list [data-wish-id=package-existing] .wish-local-position').textContent"),/Platz 1/,'gewöhnlich übernommener Bibliothekstitel wird als Wunschaufnahme erkannt');
  assert.equal(await page.evaluate("document.querySelector('#wishes-list [data-wish-id=package-existing] .wish-add')===null"),true,'keine doppelte Einplanung eines bereits vorhandenen Titels');
  await page.evaluate("studio.queue.wishQueue.replace([]);studio.queue.queueChanged()");
  await inspector.evaluate('globalThis.acceptanceWishControlEnabled=true');
  await page.evaluate('studio.wishes.wishActions.refresh()');
  await page.evaluate("document.querySelector('#wishes-list [data-wish-id=package-existing] .wish-add').click()");
  await until(()=>inspector.evaluate('globalThis.acceptanceWishCommands?.length===1'),'Wunschauftrag wird im Paket nicht vorgemerkt und übermittelt');
  assert.equal(await page.evaluate('studio.queue.queue.length'),0,'native Bestätigung wird im tatsächlichen Paket abgewartet');
  assert.equal(await page.evaluate('window.mischwerk.loadWishQueueState().then(state=>state.pendingAction.input.submissionId)'),'package-existing');
  await inspector.evaluate("Object.assign(globalThis.acceptanceWishCommands[0],{state:'applied',projectionReady:false,wishActive:null})");
  await page.evaluate('studio.wishes.wishActions.refresh()');
  assert.equal(await page.evaluate('studio.queue.queue.length'),0,'Paket wartet auf die aktuelle Rückprojektion');
  await inspector.evaluate("Object.assign(globalThis.acceptanceWishCommands[0],{projectionReady:true,wishActive:true});globalThis.acceptanceWishes[0].state='received';globalThis.acceptanceWishes[0].sourceUpdatedAt=2");
  await page.evaluate('studio.wishes.wishActions.refresh()');
  assert.equal(await page.evaluate('studio.queue.queue.length'),1);
  assert.equal(await page.evaluate("document.querySelector('#wishes-list [data-wish-id=package-existing] .wish-feedback')===null"),true,'Erfolgsquittungen verändern auch im Paket die Wunschzeile nicht');
  assert.equal(await page.evaluate("document.querySelector('#wish-actions-status').hidden"),true,'Die Paketansicht verarbeitet Routinebestätigungen im Hintergrund');
  assert.equal(await page.evaluate("window.mischwerk.loadWishQueueState().then(state=>state.pendingAction)"),null,'der gespeicherte Auftrag ist trotz unsichtbarer Quittung tatsächlich abgeschlossen');
  assert.equal(await page.evaluate("window.mischwerk.loadWishQueueState().then(state=>state.entries[0].wishId)"),'package-existing');
  await inspector.evaluate("globalThis.acceptanceSavedWish=globalThis.acceptanceWishes[0];globalThis.acceptanceWishes=globalThis.acceptanceWishes.filter(item=>item.submissionId!=='package-existing')");
  await page.evaluate('studio.wishes.wishController.refresh()');
  assert.equal(await page.evaluate('studio.queue.queue.length'),0,'native Entfernung entfernt im Paket den zugeordneten kommenden Eintrag');
  await inspector.evaluate('globalThis.acceptanceWishes.unshift(globalThis.acceptanceSavedWish);globalThis.acceptanceWishControlEnabled=false');
  await page.evaluate('studio.wishes.wishController.refresh();studio.wishes.wishActions.refresh()');
  // Ein ausschließlich lokaler Sender nimmt den wirklichen kodierten Mix an.
  let sources=0;
  const sourceSockets=new Set();
  const metadataTitles=[];
  server=net.createServer(socket=>{
    sockets.add(socket); socket.on("close",()=>sockets.delete(socket)); socket.on("error",()=>{});
    let header=Buffer.alloc(0),accepted=false;
    socket.on("data", chunk=>{
      if(accepted){recordAudio(chunk);return;}
      header=Buffer.concat([header,chunk]); const index=header.indexOf("\r\n\r\n"); if(index<0)return;
      const request=header.subarray(0,index).toString();
      if(request.startsWith("PUT ")){assert.match(request,/^PUT \/dj17 HTTP\/1\.1/);sources++;accepted=true;sourceSockets.add(socket);socket.once('close',()=>sourceSockets.delete(socket));recordAudio(header.subarray(index+4));socket.write("HTTP/1.1 200 OK\r\n\r\n");}
      else if(request.startsWith('GET /admin/metadata?')) {
        const url=new URL(request.split(' ')[1],'http://localhost');
        assert.equal(url.searchParams.get('mount'),'/dj17');
        assert.equal(url.searchParams.get('mode'),'updinfo');
        assert.equal(url.searchParams.get('charset'),'UTF-8');
        metadataTitles.push(url.searchParams.get('song'));
        const body='<iceresponse><return>1</return></iceresponse>';
        socket.end(`HTTP/1.1 200 OK\r\nContent-Type: text/xml\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
      } else socket.end("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n");
    });
  });
  server.listen(0,"127.0.0.1"); await once(server,"listening");
  const saved=await page.evaluate(`window.mischwerk.saveServerSettings(${JSON.stringify({...preset,id:"loopback-test",name:"Isolierter Sendetest",host:"127.0.0.1",port:server.address().port,tls:false,mountpoint:"/dj17",username:"synthetic-dj",password:"synthetic-loopback-only"})})`);
  assert.equal(saved.profiles.find(p=>p.id==="loopback-test").mountpoint,"/dj17");
  await page.evaluate("[...document.querySelectorAll('.queue-add-button')].slice(0,2).forEach(button=>button.click())");
  await until(async()=> (await page.evaluate('window.mischwerk.loadQueue()')).length===2,'Musik für den anschließenden Sendetest wird nicht gespeichert');
  await page.reload();
  await until(()=>page.evaluate("Boolean(document.querySelector('#broadcast-button') && !document.querySelector('#broadcast-button').disabled && document.querySelectorAll('.queue-add-button').length >= 2)"),"Sendesteuerung nach Einrichtung nicht verfügbar");
  await page.evaluate("globalThis.acceptanceAudioEvents=[]; window.mischwerk.onAudioEvent(e=>acceptanceAudioEvents.push(e)); document.querySelector('#broadcast-button').click()");
  await until(()=>page.evaluate("document.querySelector('#broadcast-start-dialog').open"),"Sendevorbereitung öffnet nicht").catch(async e=>{console.error(await page.evaluate("({status:document.querySelector('#broadcast-status').textContent,button:document.querySelector('#broadcast-button').textContent,dialogs:[...document.querySelectorAll('dialog')].filter(d=>d.open).map(d=>d.id),queue:document.querySelector('#queue-count').textContent})"));throw e;});
  await page.evaluate(`document.querySelector('#show-intro').value=${JSON.stringify(jinglesCatalog.tracks.find(t=>t.title==='Intro').id)}; document.querySelector('#show-outro').value=${JSON.stringify(jinglesCatalog.tracks.find(t=>t.title==='Outro').id)}; document.querySelector('#broadcast-start-dialog button[value="start"]').click()`);
  await until(()=>page.evaluate("!document.querySelector('#broadcast-start-dialog').open"),"Vorbereitung wird nicht übernommen");
  assert.equal((await page.evaluate('window.mischwerk.loadShowPreparation()')).introTrackId,jinglesCatalog.tracks.find(t=>t.title==='Intro').id);
  // Das close-Ereignis des nativen Dialogs beendet erst danach den Bearbeitungsmodus.
  await sleep(250);
  await page.evaluate("document.querySelector('#broadcast-button').click()");
  await until(()=>page.evaluate("!document.querySelector('#broadcast-start-notice').hidden && document.querySelector('#broadcast-start-countdown').textContent==='Sendestart in 1:23'"),'AutoDJ-Countdown erscheint im wirklichen Programmpaket nicht');
  assert.equal(sources,0,'während des AutoDJ-Titels bleibt der Sendeserver unverbunden');
  assert.equal(await page.evaluate("acceptanceAudioEvents.some(e=>e.type==='jingle-ended')"),false);
  assert.match(await page.evaluate("document.querySelector('#broadcast-button').textContent"),/Sendestart abbrechen/);
  const countdownImage=await page.send('Page.captureScreenshot',{format:'png'});
  await fs.writeFile(path.join(work,'packaged-auto-dj-countdown.png'),Buffer.from(countdownImage.data,'base64'));
  await inspector.evaluate('globalThis.acceptanceAutoDjRetry=true;globalThis.acceptanceAutoDjClockOffset=95000;globalThis.acceptanceAutoDjReleased=true');
  await until(()=>page.evaluate("document.querySelector('#broadcast-start-track').textContent.includes('automatisch erneut abgefragt')"),'Statuswiederholung wird im Programmpaket nicht sichtbar');
  assert.equal(sources,0,'während einer veralteten Antwort wird die Source nicht voreilig verbunden');
  await until(()=>page.evaluate("document.querySelector('#broadcast-start-track').textContent.includes('Synthetischer AutoDJ-Folgetitel')"),'nach verspäteter Erholung wird der laufende Folgetitel nicht neu abgewartet');
  assert.equal(sources,0,'auch der inzwischen laufende Folgetitel wird nicht abgeschnitten');
  await until(()=>sources===1,"Lokaler Sender wird nicht verbunden").catch(async e=>{console.error(await page.evaluate("document.querySelector('#broadcast-status').textContent"));throw e;});
  console.log('Lokale Sendung verbunden.');
  await until(()=>page.evaluate("acceptanceAudioEvents.some(e=>e.type==='jingle-ended')"),"Intro läuft nicht vollständig");
  await until(()=>page.evaluate("document.querySelector('#deck-a-play').getAttribute('aria-label') === 'Wiedergabe pausieren' || document.querySelector('#deck-b-play').getAttribute('aria-label') === 'Wiedergabe pausieren'"),"Mixpilot startet keine Musik nach dem Intro");
  await until(()=>metadataTitles.includes('Synthetischer Funktionstest - Titel A'),'Interpret und Musiktitel fehlen am Source-Metadatenweg');
  await until(()=>capturedBytes>60000,"Kein Sendemix aus dem Paket empfangen");
  assert.equal(await page.evaluate("document.querySelector('#dj-handover-button').hidden"),true,'Zusätzliche lokale Streamprofile erhalten keine öffentliche DJ-Übergabe');
  let soakResult=null;
  if(soakSeconds) {
    const started=Date.now();let checks=0,maxUiRoundTripMs=0,interruptions=0;
    let nextInterruption=soakSeconds/3;
    while(Date.now()-started < soakSeconds*1000) {
      const before=Date.now();
      const state=await page.evaluate(`(async()=>{
        const queue=await window.mischwerk.loadQueue();
        if(studio.queue.queue.length<3) for(let i=0;i<6;i++) document.querySelectorAll('.queue-add-button')[i%2].click();
        return {ready:document.readyState==='complete',gated:!document.querySelector('#auth-gate').hidden,
          metadataError:!document.querySelector('#broadcast-metadata-notice').hidden};
      })()`);
      maxUiRoundTripMs=Math.max(maxUiRoundTripMs,Date.now()-before);
      assert.equal(state.ready,true);assert.equal(state.gated,false);assert.equal(state.metadataError,false);
      assert.ok(maxUiRoundTripMs<2000,'Oberfläche und Bibliotheks-IPC antworten während der Sendung innerhalb von zwei Sekunden');
      checks++;
      const elapsed=(Date.now()-started)/1000;
      if(interruptions<2 && elapsed>=nextInterruption) {
        const beforeSources=sources,beforeBytes=capturedBytes;
        for(const socket of sourceSockets) socket.destroy();
        await until(()=>sources>beforeSources && capturedBytes>beforeBytes+4096,'Sendemix erholt sich nach Verbindungsunterbrechung nicht',15000);
        interruptions++;nextInterruption+=soakSeconds/3;
        assert.equal(await page.evaluate("acceptanceAudioEvents.filter(e=>e.type==='jingle-ended').length"),1,'Intro wird nach Wiederverbindung nicht erneut abgespielt');
      }
      if(checks%60===0)console.log(`Probelauf: ${Math.round(elapsed)} Sekunden, ${checks} Bedienprüfungen, ${sources} Source-Verbindungen.`);
      await sleep(1000);
    }
    assert.ok(metadataTitles.filter(title=>title.startsWith('Synthetischer Funktionstest - ')).length>=Math.max(2,Math.floor(soakSeconds/20)),'Musiktitel wechseln während des Probelaufs weiter');
    soakResult={seconds:Math.round((Date.now()-started)/1000),uiChecks:checks,maxUiRoundTripMs,simulatedConnectionLosses:interruptions,sourceConnections:sources};
  }
  await page.evaluate("document.querySelector('#broadcast-button').click()");
  await until(()=>page.evaluate("acceptanceAudioEvents.filter(e=>e.type==='jingle-ended').length === 2"),"Outro läuft nicht vollständig");
  await until(()=>page.evaluate("document.querySelector('#broadcast-button').textContent.includes('Sendung vorbereiten')"),"Sendung wird nicht sauber beendet");
  assert.ok(metadataTitles.includes('Radio MischWerk - Live bei Radio MischWerk'),'Zusätzlicher lokaler Stream veröffentlicht einen neutralen Namen');
  assert.equal(metadataTitles.at(-1),'Radio MischWerk - Live bei Radio MischWerk','Outro-Dateiname und Sendezugang bleiben verborgen');
  assert.ok(metadataTitles.every(title=>!/(?:Intro|Outro)/.test(title)),'kein Jingle-Name wird veröffentlicht');
  const mix=path.join(work,"loopback.mp3"); await fs.writeFile(mix,Buffer.concat(captured));
  const decoded=spawnSync(ffmpeg,["-v","error","-i",mix,"-f","f32le","-ac","1","pipe:1"],{windowsHide:true,maxBuffer:Math.max(16000000,(soakSeconds+45)*44100*4)});
  assert.equal(decoded.status,0,decoded.stderr?.toString());
  let square=0;for(let i=0;i+4<=decoded.stdout.length;i+=4)square+=decoded.stdout.readFloatLE(i)**2;
  assert.ok(Math.sqrt(square/(decoded.stdout.length/4))>.01,"Sendemix ist stumm");
  if(soakResult) {
    let silentSeconds=0;
    for(let offset=0;offset+44100*4<=decoded.stdout.length;offset+=44100*4) {
      let sum=0;for(let i=offset;i<offset+44100*4;i+=4)sum+=decoded.stdout.readFloatLE(i)**2;
      if(Math.sqrt(sum/44100)<.001)silentSeconds++;
    }
    assert.ok(silentSeconds<=2,'keine längere codierte Stille trotz gefüllter Warteschlange');
    assert.ok(decoded.stdout.length/4/44100>=soakSeconds-15,'der aufgezeichnete Sendemix deckt den Probelauf ab');
    Object.assign(soakResult,{silentSeconds,decodedSeconds:Number((decoded.stdout.length/4/44100).toFixed(2))});
  }
  // Den echten Ordnerwächter und die tatsächliche Paketoberfläche gemeinsam prüfen.
  const acquired = path.join(music,'ZZ-Ergaenzung.mp3');
  const made=spawnSync(ffmpeg,['-v','error','-f','lavfi','-i','sine=frequency=550:duration=3','-ac','2',
    '-metadata','title=Ergänzung','-metadata','artist=Synthetischer Funktionstest','-y',acquired],{windowsHide:true});
  assert.equal(made.status,0,made.stderr?.toString());
  await until(()=>page.evaluate("document.querySelectorAll('#missing-wishes-list [data-wish-id]').length===0 && document.querySelectorAll('#wishes-list [data-wish-id]').length===2"),'neu beschaffte Musik entfernt den Eintrag nicht aus dem Fehlbestand');
  // Der echte Ordnerwächter kann noch die Analyse dieser neuen Datei ausführen.
  // Windows verweigert dann vorübergehend das Löschen; dauerhaft gesperrt bleibt ein Fehler.
  const removalDeadline = Date.now() + 10000;
  for (;;) {
    try { await fs.unlink(acquired); break; }
    catch (error) {
      if (!['EBUSY', 'EPERM', 'EACCES'].includes(error.code) || Date.now() >= removalDeadline) throw error;
      await sleep(100);
    }
  }
  await until(()=>page.evaluate("document.querySelectorAll('#missing-wishes-list [data-wish-id]').length===1"),'entfernte Musik wird im Paket nicht erneut als fehlend erkannt');
  await inspector.evaluate("globalThis.acceptanceWishes=globalThis.acceptanceWishes.map(wish=>({...wish,position:3-wish.position,sourceUpdatedAt:2}))");
  await until(()=>page.evaluate("document.querySelector('#wishes-list [data-wish-id]')?.dataset.wishId==='package-missing'"),'eine geänderte Quellreihenfolge wird im Paket nicht übernommen');
  await inspector.evaluate("globalThis.acceptanceWishFailure=true");
  await until(()=>page.evaluate("!document.querySelector('#wishes-status').hidden && document.querySelector('#wishes-status').dataset.error==='true'"),'Abruffehler wird im Paket nicht angezeigt');
  assert.equal(await page.evaluate("document.querySelectorAll('#wishes-list [data-wish-id]').length"),2,'ein Abruffehler löscht den bekannten Bestand nicht');
  await inspector.evaluate("globalThis.acceptanceWishFailure=false;globalThis.acceptanceWishes=globalThis.acceptanceWishes.filter(wish=>wish.submissionId!=='package-missing')");
  await until(()=>page.evaluate("document.querySelectorAll('#wishes-list [data-wish-id]').length===1 && document.querySelectorAll('#missing-wishes-list [data-wish-id]').length===0 && document.querySelector('#wishes-status').hidden"),'erledigter Wunsch oder erneuter Abruf wird nicht übernommen');
  console.log('Wunschliste im Paket: Übernahme, echter Ordnerwächter, Reihenfolge, Abruffehler und Erledigung geprüft.');
  await page.evaluate("document.querySelector('#settings-close').click(); document.querySelector('#help-open').click()");
  assert.equal(await page.evaluate("document.querySelector('#help-dialog').open"),true);
  const screenshot=await page.send("Page.captureScreenshot",{format:"png"}); await fs.writeFile(path.join(work,"packaged-help.png"),Buffer.from(screenshot.data,"base64"));
  await page.evaluate("document.querySelector('#guided-tour-start').click()");
  for(let step=1;step<=23;step++) {
    await until(()=>page.evaluate(`document.querySelector('#guided-tour-dialog').open && document.querySelector('#guided-tour-progress').textContent === 'Schritt ${step} von 23'`),'Schritt der interaktiven Führung fehlt');
    await sleep(40);
    assert.equal(await page.evaluate("(()=>{const r=document.querySelector('#guided-tour-card').getBoundingClientRect();return r.width>0 && r.height>0 && r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight;})()"),true,'Führung bleibt vollständig im Fenster');
    await page.evaluate("document.querySelector('#guided-tour-next').click()");
  }
  await until(()=>page.evaluate("!document.querySelector('#guided-tour-dialog').open"),'Führung wird nicht beendet');
  if (genreReference) await verifyReceivedGenres();
  // Tatsächliche neue Handler mit fehlendem Broadcast- und älterem Wish-Vertrag.
  await inspector.evaluate(`(async()=>{
    const runtime=process.getBuiltinModule('module').createRequire(process.resourcesPath+'/app.asar/package.json')('./src/main.js');
    const store=runtime.profiles.getSettingsStore(),saved=await store.read();
    const manual=saved.serverProfiles.find(p=>p.id==='loopback-test'),preset=saved.serverProfiles.find(p=>p.id==='default');
    const official={...preset,...manual,id:'default',name:'Synthetisches freigegebenes Ziel',moderatorId:'17'};
    await store.save({serverProfiles:saved.serverProfiles.map(p=>p.id==='default'?official:p),activeServerId:'default',showPreparation:{topic:'Gespeicherter Vorschlag',introTrackId:null,outroTrackId:null}});
    globalThis.acceptanceContractBinding={access:{...official,password:'synthetic-loopback-only'},targetBindingRevision:'1:2'};
    globalThis.acceptanceContractProbe=true;
  })()`);
  await page.reload();
  await until(()=>page.evaluate("!document.querySelector('#public-broadcast').hidden && document.querySelector('#public-broadcast-topic').textContent.includes('Gespeicherter Vorschlag')"),'gespeichertes Thema fehlt nach tatsächlichem Paket-Neuladen');
  await page.evaluate("for(const d of document.querySelectorAll('dialog[open]'))d.close()");
  assert.equal(await page.evaluate("document.querySelector('#public-wishbox-toggle').disabled"),false,'Wunschbox lässt sich im tatsächlichen Paket vor der Sendung wählen');
  await page.evaluate("document.querySelector('#public-wishbox-toggle').click()");
  await until(()=>page.evaluate("window.mischwerk.loadShowPreparation().then(value=>value.wishboxOpen===false)"),'Vorabwahl wird nicht im tatsächlichen Profil gespeichert');
  await page.reload();
  await until(()=>page.evaluate("!document.querySelector('#public-wishbox-toggle').disabled && document.querySelector('#public-wishbox-toggle').getAttribute('aria-pressed')==='false'"),'Start ohne Wunschbox bleibt nach Paket-Neustart nicht erhalten');
  assert.equal(await page.evaluate("document.querySelector('#public-wishbox-state').hidden"),true,'keine sichtbare zusätzliche Zustandszeile');
  await page.evaluate("for(const d of document.querySelectorAll('dialog[open]'))d.close()");
  await page.evaluate("studio.wishes.wishController.refresh();studio.wishes.wishActions.refresh()");
  assert.equal((await inspector.evaluate('acceptanceContractRequests')).length,0,'inaktiver Start sendet weder Queue- noch leere Statusabfrage an den alten Vertrag');
  assert.equal(await page.evaluate("document.querySelector('#wish-actions-status').dataset.error"),'false');
  await page.evaluate("document.querySelector('#topic-edit').click()");
  await until(()=>page.evaluate("!document.querySelector('#topic-editor').hidden"),'Themenbearbeitung direkt im Paketpanel fehlt');
  await page.evaluate("document.querySelector('#show-topic').value='Nur Entwurf'");
  assert.match(await page.evaluate("document.querySelector('#public-broadcast-topic').textContent"),/Gespeicherter Vorschlag/);
  await page.evaluate("document.querySelector('#topic-editor [value=cancel]').click()");await sleep(100);
  assert.equal((await page.evaluate('window.mischwerk.loadShowPreparation()')).topic,'Gespeicherter Vorschlag');
  await page.evaluate("document.querySelector('#topic-edit').click()");
  await until(()=>page.evaluate("!document.querySelector('#topic-editor').hidden"),'Thema erneut direkt im Panel bearbeiten');
  await page.evaluate("document.querySelector('#show-topic').value='Dies und Das';document.querySelector('#topic-editor [value=save]').click()");
  await until(()=>page.evaluate("document.querySelector('#topic-editor').hidden && document.querySelector('#public-broadcast-topic').textContent.includes('Dies und Das')"),'übernommenes Thema fehlt im tatsächlichen Panel');
  assert.equal(await page.evaluate("document.querySelector('#public-broadcast-status').hidden"),true,'kein doppelter Offline-Status im Paket');
  await page.reload();await page.evaluate("for(const d of document.querySelectorAll('dialog[open]'))d.close()");
  assert.match(await page.evaluate("document.querySelector('#public-broadcast-topic').textContent"),/^Dies und Das$/);
  assert.equal(await page.evaluate("document.querySelector('.main-area').contains(document.querySelector('#public-broadcast'))&&!document.querySelector('.bottom-strip #public-broadcast')"),true,'Thema steht oberhalb der Wunschspalte, ohne große Grafik oder lose Statuszeile');
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('#public-broadcast-topic-heading')).fontSize===getComputedStyle(document.querySelector('#wishes-heading')).fontSize&&getComputedStyle(document.querySelector('#public-wishbox-heading')).fontSize===getComputedStyle(document.querySelector('#wishes-heading')).fontSize"),true);
  const topicShot=await page.send('Page.captureScreenshot',{format:'png'});
  await fs.mkdir(path.join(root,'../../build/live-studio/validation'),{recursive:true});
  await fs.writeFile(path.join(root,'../../build/live-studio/validation/studio-prepared-topic-package.png'),Buffer.from(topicShot.data,'base64'));
  await page.evaluate("document.querySelector('#broadcast-button').click()");
  await until(()=>page.evaluate("document.querySelector('#broadcast-start-dialog').open"),'Vorbereitung nach Neustart fehlt');
  assert.equal(await page.evaluate("document.querySelector('#public-broadcast-topic').textContent"),'Dies und Das');
  assert.equal(await page.evaluate("Boolean(document.querySelector('#broadcast-start-dialog #show-topic'))"),false,'Sendevorbereitung enthält kein zweites Themenfeld');
  await page.evaluate("document.querySelector('#broadcast-start-dialog button[value=start]').click()");await sleep(150);
  const sourcesBefore=sources;
  await page.evaluate("document.querySelector('#broadcast-button').click()");
  await until(()=>page.evaluate("document.querySelector('#public-broadcast-status').textContent.includes('noch nicht verfügbar')"),'fehlender Broadcast-Endpunkt wird nicht klar angezeigt');
  assert.equal(sources,sourcesBefore,'fehlender öffentlicher Endpunkt darf keinen Sourceaufbau auslösen');
  assert.notEqual(await page.evaluate("document.querySelector('#station-state-label').textContent"),'ON AIR');
  assert.equal((await page.evaluate('window.mischwerk.loadShowPreparation()')).topic,'Dies und Das');
  const probePending={input:{contractVersion:2,operation:'submit',requestId:require('node:crypto').randomUUID(),submissionId:'synthetic-waiting',action:'accept',
    expectedWishRevision:1,expectedState:'queued',expectedPosition:1,expectedSourceUpdatedAt:1,issuedAt:1},trackId:catalog.tracks[0].id};
  // Gespeichertes Ausgangsjournal über den regulären Speicher- und Ladeweg des Studios einspielen.
  await page.evaluate(`(async(pending)=>{const [ids,state]=await Promise.all([window.mischwerk.loadQueue(),window.mischwerk.loadWishQueueState()]);await window.mischwerk.saveQueue(ids,{...state,pendingAction:pending});await studio.library.restoreCollections();})(${JSON.stringify(probePending)})`);
  const beforePending=await page.evaluate('window.mischwerk.loadWishQueueState()');
  await page.evaluate('studio.wishes.wishActions.refresh()');
  assert.deepEqual(await page.evaluate('window.mischwerk.loadWishQueueState()'),beforePending,'älterer Wunschvertrag verändert das gespeicherte Ausgangsjournal nicht');
  assert.equal(await page.evaluate("document.querySelector('#wish-actions-status').dataset.error"),'false');
  assert.match(await page.evaluate("document.querySelector('#wish-actions-status').textContent"),/Offene Wunschaufträge bleiben gespeichert/);
  const contractRequests=await inspector.evaluate('acceptanceContractRequests');
  assert.ok(contractRequests.every(r=>r.body.contractVersion===2&&r.body.operation==='status'),'ausschließlich V2-Belegabfragen, kein Fallback und keine Mutation');
  assert.ok(contractRequests.some(r=>r.endpoint==='studioWishAction'&&r.body.requestIds[0]===probePending.input.requestId));
  await page.evaluate(`(async(pending)=>{const [ids,state]=await Promise.all([window.mischwerk.loadQueue(),window.mischwerk.loadWishQueueState()]);await window.mischwerk.saveQueue(ids,{...state,pendingAction:pending});await studio.library.restoreCollections();})(null)`);
  console.log('Tatsächliches Paket: gespeichertes Thema, Entwurf/Neustart, fehlender Broadcast-Endpunkt und alter Wunschvertrag ohne falschen Nutzerfehler geprüft.');
  const queueBeforeSignOut=await page.evaluate('window.mischwerk.loadQueue()');
  await page.evaluate("document.querySelector('#settings-close').click(); document.querySelector('#account-chip').click(); document.querySelector('#cloud-sign-out').click()");
  await until(()=>page.evaluate("!document.querySelector('#auth-gate').hidden && document.querySelector('#app-shell').hidden"),'Abmelden über die Initialen gibt die Anmeldung im Programmpaket nicht frei');
  assert.equal(await page.evaluate("document.querySelector('#account-chip').disabled"),true);
  assert.equal(await page.evaluate("document.querySelector('#queue-count').textContent"),'0 Titel');
  assert.deepEqual(await page.evaluate('window.mischwerk.loadQueue()'),queueBeforeSignOut,'Abmelden erhält die gespeicherte Warteschlange des bisherigen Kontos');
  const result={passed:true,actualPackagedProcess:true,freshProfile:true,publicServerDefaults:true,personalMountpoint:"/dj17",musicImported:2,jinglesImported:2,realUiQueue:true,realNativeDeckPlayback:true,playlistPersistence:true,uiSendPreparation:true,fullIntroAndOutro:true,mixpilotAfterIntro:true,sourceMetadata:true,metadataTitles,localEncodedAudioBytes:capturedBytes,nonSilentMp3:true,helpDialog:true,guidedTourSteps:23,singleGuidedTour:true,wishesInPackagedApp:true,realLibraryWatcherUpdatesMissingWishes:true,wishOrderAndCompletion:true,wishFailureAndRecovery:true,initialsAccountMenu:true,accountSettingsAccessible:true,actualSignOutHandler:true,signOutPreservesStoredQueue:true,savedPreparationTopicAfterRestart:true,draftDoesNotPublishTopic:true,missingBroadcastEndpointBlocksSource:true,olderWishEndpointNeutral:true,pendingJournalPreserved:true,noV1Fallback:true,soak:soakResult,physicalMicrophoneRecorded:false,productionBroadcast:false};
  await fs.writeFile(path.join(root,"../../build/live-studio/packaged-app-results.json"),JSON.stringify(result,null,2)+"\n");
  if(soakResult)await fs.writeFile(path.join(root,"../../build/live-studio/simulation-soak-results.json"),JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result,null,2));
}
main().catch(async e=>{
  console.error(e.stack);
  if (inspector) {
    try { console.error('Isolierte Speicherantworten:', await inspector.evaluate('globalThis.acceptanceQueueEvents')); }
    catch (error) { console.error('Speicherantworten nicht lesbar:', error.message); }
  }
  if (page) {
    try {
      console.error('Isolierter Paketstatus:', await page.evaluate(`(async () => ({
        queueReady: studio.queue.isReady(), queue: [...studio.queue.queue], storedQueue: await window.mischwerk.loadQueue(),
        libraryStatus: document.querySelector('#library-status')?.textContent,
        authHidden: document.querySelector('#auth-gate').hidden,
        shellInert: document.querySelector('#app-shell').inert,
        dialogs: [...document.querySelectorAll('dialog[open]')].map(dialog => dialog.id)
      }))()`));
    } catch (error) { console.error('Paketstatus nicht lesbar:', error.message); }
  }
  process.exitCode=1;
}).finally(async()=>{
  try { await inspector?.send('Debugger.resume'); } catch {}
  try { await inspector?.evaluate("setTimeout(() => process.getBuiltinModule('module').createRequire(process.resourcesPath + '/app.asar/package.json')('electron').app.exit(0),50)"); } catch {}
  page?.close();inspector?.close(); for(const s of sockets)s.destroy(); server?.close();
  if(child && child.exitCode===null){await sleep(1000);if(child.exitCode===null)child.kill();}
});
