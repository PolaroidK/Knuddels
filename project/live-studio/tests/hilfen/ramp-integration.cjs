"use strict";
// Gemeinsame Abnahme: Der Redaktionsclient schreibt die Testdatei über seinen echten
// Abgleich. Dieser Prozess beobachtet sie nur im wirklichen Studio-Paket.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { Cdp, endpoint, freePort, until, sleep } = require("./cdp-client.cjs");
const { validateRamp, projectRamp } = require("../../src/ramp-contract");
const { audioIdentity } = require("../../src/ramp-metadata");
const { auditRampPlayback } = require("./ramp-wiedergabe.cjs");
const root = path.resolve(__dirname, "../..");
const appRoot = path.resolve(process.argv[2] || "");
const manifestPath = process.argv[3] && path.resolve(process.argv[3]);
const harnessSmoke = process.argv.includes("--harness-smoke");
const reviewReceived = process.argv.includes("--review-received");
const requireAutomatic = process.argv.includes("--require-automatic-reference");
const reportPrefix = requireAutomatic ? "ramp-automatic-reference" : "ramp-integration";
const controlOption = process.argv.find(value => value.startsWith("--control-directory="));
const control = path.resolve(controlOption ? controlOption.slice("--control-directory=".length)
  : path.join(root, "../../build/live-studio/test-work", requireAutomatic ? "ramp-automatic-integration" : "ramp-shared-integration"));
assert.ok(control.toLowerCase().startsWith((path.join(root, "../../build/live-studio/test-work") + path.sep).toLowerCase()), "Bereitschaftsmarker gehören in den isolierten Studio-Prüfbereich");
let child, inspector, page, testRunId;

async function manifest() {
  for (let attempt = 0; ; attempt++) {
    try { return JSON.parse(await fs.readFile(manifestPath, "utf8")); }
    catch (error) { if (attempt >= 4) throw error; await sleep(25); }
  }
}
async function signal(name, value) {
  const destination = path.join(control, name + ".json");
  const temporary = destination + ".pending";
  await fs.writeFile(temporary, JSON.stringify({ testRunId, ...value }, null, 2) + "\n");
  await fs.rename(temporary, destination);
}
async function waitForProducerStage(stage) {
  await until(async () => {
    const current = await manifest();
    if (current.stage === "failed")
      throw new Error("Redaktionsabgleich fehlgeschlagen: " + (current.failure || "siehe Producer-Beleg"));
    return current.stage === stage;
  }, `Echter Redaktionsabgleich für Phase ${stage} noch nicht bestätigt`, 300000);
}
async function closeSetup() {
  await page.evaluate("document.querySelector('#settings-close').click()");
  await until(() => page.evaluate("!document.querySelector('#settings-dialog').open"), "Einrichtungsdialog verdeckt die Decks");
  await page.evaluate("if(!globalThis.rampNativeObserverInstalled){globalThis.rampNativeObserverInstalled=true;globalThis.rampNativeRevision=0;globalThis.rampNativeStatus=null;window.mischwerk.onAudioEvent(event=>{if(event.type==='status'){globalThis.rampNativeStatus=event;globalThis.rampNativeRevision++;}})}");
}
async function startPackage(work, musicFolder) {
  const inspectorPort = await freePort(), pagePort = await freePort();
  child = spawn(path.join(appRoot, "MischWerk Live Studio.exe"), [
    `--user-data-dir=${path.join(work, "profile")}`, `--inspect-brk=127.0.0.1:${inspectorPort}`,
    `--remote-debugging-port=${pagePort}`, "--remote-debugging-address=127.0.0.1", "--disable-gpu",
  ], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  child.stderr.on("data", () => {});
  const target = await endpoint(inspectorPort, target => Boolean(target.webSocketDebuggerUrl));
  inspector = await Cdp.connect(target.webSocketDebuggerUrl);
  await inspector.send("Runtime.enable"); await inspector.send("Debugger.enable");
  await inspector.send("Debugger.setBreakpointByUrl", { lineNumber: 0, urlRegex: "app\\.asar[/\\\\]src[/\\\\]main\\.js$" });
  await inspector.send("Runtime.runIfWaitingForDebugger");
  let frame;
  while (!frame) {
    const paused = await until(() => inspector.paused.shift(), "Paket-Einstieg nicht angehalten");
    frame = paused.callFrames.find(frame => /app\.asar[/\\]src[/\\]main\.js$/.test(inspector.scripts.get(frame.location.scriptId) || frame.url));
    if (!frame) await inspector.send("Debugger.resume");
  }
  const bootstrap = `(() => {
    const electron = require('electron'), Module = require('node:module'), originalLoad = Module._load;
    process.execArgv = process.execArgv.filter(arg => !arg.startsWith('--inspect'));
    const HiddenWindow = new Proxy(electron.BrowserWindow, {construct(target, [options]) {
      return new target({...options, show:false, webPreferences:{...options.webPreferences, offscreen:true}});
    }});
    const workers = require('node:worker_threads');
    const TestWorker = new Proxy(workers.Worker, {construct(target, [file, options]) {
      return new target(file, {...options, execArgv:[]});
    }});
    Module._load = function(name, ...args) {
      if(name === 'electron') return {...electron, BrowserWindow:HiddenWindow};
      if(name === 'node:worker_threads') return {...workers, Worker:TestWorker};
      return originalLoad.call(this, name, ...args);
    };
    globalThis.rampTestMusicFolder = ${JSON.stringify(musicFolder)};
    electron.dialog.showOpenDialog = async () => ({canceled:false, filePaths:[globalThis.rampTestMusicFolder]});
    // Nur Konto- und Geräteumgebung isolieren. Kein Ersatz für Katalog, Tags,
    // Audio-Engine, Ordnerwächter, Cache oder den extern ausgeführten Abgleich.
    const handle = electron.ipcMain.handle.bind(electron.ipcMain);
    electron.ipcMain.handle = (channel, handler) => handle(channel, async(event, request, ...args) => {
      if(channel === 'cloud:status') return {configured:true, signedIn:true, uid:'ramp-integration',
        email:'ramp@example.invalid', displayName:'Ramp-Abnahme', cloudEncryptionReady:true};
      if(channel === 'cloud:load-profile') return {preferences:{theme:'blue',mode:'dark'},queueRestored:false,unmatchedQueueCount:0};
      if(channel === 'cloud:load-dj-handover') return null;
      if(channel === 'cloud:list-dj-accounts' || channel === 'cloud:load-live-studio-wishes') return [];
      if(channel === 'cloud:studio-wish-status') return {available:false,commands:[],serverTime:Date.now()};
      if(channel.startsWith('cloud:')) throw new Error('Keine entfernte Studio-Anfrage im isolierten Ramp-Test: '+channel);
      if(channel === 'audio:command' && ['microphone-start','microphone-prepare'].includes(request?.action)) return {prepared:false,playing:false};
      if(channel === 'audio:command' && request?.action === 'microphone-devices') return {devices:[]};
      if(channel === 'audio:command' && request?.action === 'microphone-hotkey') return {configured:false};
      return handler(event, request, ...args);
    });
    return true;
  })()`;
  const injected = await inspector.send("Debugger.evaluateOnCallFrame", { callFrameId: frame.callFrameId, expression: bootstrap, returnByValue: true });
  assert.equal(injected.result?.value, true, JSON.stringify(injected));
  await inspector.send("Debugger.setBreakpointsActive", { active: false });
  await inspector.send("Debugger.resume"); await inspector.send("Debugger.disable");
  const ui = await endpoint(pagePort, target => target.type === "page" && target.url.endsWith("/src/index.html"));
  page = await Cdp.connect(ui.webSocketDebuggerUrl); await page.send("Runtime.enable");
  await until(() => page.evaluate("document.querySelector('#auth-gate')?.hidden && !document.querySelector('#app-shell').inert && studio.queue.isReady()"), "Isoliertes Studio nicht bereit");
  await closeSetup();
}
async function stopPackage() {
  try { await inspector?.send("Debugger.resume"); } catch {}
  try { await inspector?.evaluate("setTimeout(()=>process.getBuiltinModule('module').createRequire(process.resourcesPath+'/app.asar/package.json')('electron').app.exit(0),50)"); } catch {}
  page?.close(); inspector?.close(); page = inspector = null;
  if (child && child.exitCode === null) { await sleep(800); if (child.exitCode === null) child.kill(); }
  child = null;
}
async function rampFromCatalog(filePath) {
  const id = await inspector.evaluate(`(()=>{const require=process.getBuiltinModule('module').createRequire(process.resourcesPath+'/app.asar/package.json');return [...require('../../scripts/src/main.js').catalog.mediaFiles].find(([,file])=>file.toLowerCase()===${JSON.stringify(filePath.toLowerCase())})?.[0]||null;})()`);
  if (!id) return null;
  return page.evaluate(`(()=>{const track=studio.library.tracks.get(${JSON.stringify(id)});return track?{id:track.id,ramp:track.ramp,rampIssue:track.rampIssue}:null;})()`);
}
async function verifyDecks(trackId, expected, phase) {
  for (const name of ["A", "B"]) {
    await page.evaluate(`studio.playback.loadTrack('${name}',${JSON.stringify(trackId)},false)`);
    await until(() => page.evaluate(`rampNativeStatus?.decks.some(deck=>deck.deck==='${name}' && deck.loaded && deck.duration>0)`), "Native Dateidauer fehlt");
    const before = await page.evaluate(`({deck:studio.playback.decks.${name},value:document.querySelector('#deck-${name.toLowerCase()}-ramp output').textContent})`);
    assert.equal(before.value, projectRamp(expected, before.deck.position, before.deck.duration).value);
  }
  await page.evaluate("document.querySelector('#deck-a-play').click()");
  await until(() => page.evaluate("studio.playback.decks.A.playing && studio.playback.decks.A.position>0.35"), "Native Wiedergabe läuft nicht");
  await page.evaluate("document.querySelector('#deck-a-play').click()");
  await until(() => page.evaluate("!studio.playback.decks.A.playing"), "Native Pause fehlt");
  await sleep(200);
  const paused = await page.evaluate("document.querySelector('#deck-a-ramp output').textContent");
  await sleep(250); assert.equal(await page.evaluate("document.querySelector('#deck-a-ramp output').textContent"), paused);
  const targetMs = Math.max(0, (expected.rampMs ?? 0) - 400);
  const beforeSeek = await page.evaluate("rampNativeRevision");
  await page.evaluate(`(()=>{const seek=document.querySelector('#deck-a-seek');seek.value=String(${targetMs}/1000/studio.playback.decks.A.duration*1000);seek.dispatchEvent(new Event('change'));})()`);
  await until(() => page.evaluate(`rampNativeRevision>${beforeSeek} && rampNativeStatus.decks.some(deck=>deck.deck==='A' && Math.abs(deck.position*1000-${targetMs})<150)`), "Bestätigte native Seekposition fehlt");
  const after = await page.evaluate("({deck:rampNativeStatus.decks.find(deck=>deck.deck==='A'),value:document.querySelector('#deck-a-ramp output').textContent})");
  assert.equal(after.value, projectRamp(expected, after.deck.position, after.deck.duration).value);
  assert.equal(await page.evaluate("studio.playback.decks.B.position"), 0, "Zweites Deck bleibt unabhängig");
  if (phase) {
    assert.equal(await page.evaluate("document.querySelectorAll('dialog[open]').length"), 0, "Decknachweis muss sichtbar sein");
    assert.equal(await page.evaluate("document.querySelector('#deck-a-elapsed').textContent"), await page.evaluate("studio.shell.formatTime(rampNativeStatus.decks.find(deck=>deck.deck==='A').position)"), "Deckuhr und native Seekposition stimmen überein");
    await inspector.evaluate("process.getBuiltinModule('module').createRequire(process.resourcesPath+'/app.asar/package.json')('electron').BrowserWindow.getAllWindows()[0].webContents.invalidate()");
    await sleep(150);
    const screenshot = await page.send("Page.captureScreenshot", { format: "png" });
    await fs.mkdir(path.join(root, "../../build/live-studio/validation"), { recursive: true });
    await fs.writeFile(path.join(root, `../../build/live-studio/validation/${harnessSmoke ? "ramp-harness-smoke" : reportPrefix}-${phase}.png`), Buffer.from(screenshot.data, "base64"));
  }
  await page.evaluate("Promise.all([studio.playback.unloadDeck('A'),studio.playback.unloadDeck('B')])");
  await until(() => page.evaluate("!studio.playback.decks.A.trackId && !studio.playback.decks.B.trackId"), "Decks geben die Testdatei nicht frei");
  return { pause: true, seek: true, independentDecks: true };
}
async function main() {
  assert.ok(manifestPath, "Aufruf: node tests/hilfen/ramp-integration.cjs <Programmpaket> <Liefermanifest.json>");
  const plan = await manifest(); assert.equal(plan.schema, 1); assert.equal(plan.stage, reviewReceived ? "corrected" : "initial");
  testRunId = plan.testRunId || manifestPath;
  const first = validateRamp(plan.firstRamp), corrected = validateRamp(plan.correctedRamp);
  let analysisProofSha256 = null;
  let observedAnalysisProof = null;
  if (requireAutomatic) {
    assert.equal(harnessSmoke, false, "Ein Trockenlauf belegt keine automatische Erkennung");
    assert.equal(first.origin, "automatic"); assert.equal(first.state, "estimated");
    assert.doesNotMatch(first.method, /(?:^|[-_.])(fixture|smoke|test)(?:$|[-_.])/i, "Eine Vertragsmarke ist keine automatisch ermittelte Referenz");
    assert.ok(typeof plan.analysisProof === "string" && path.isAbsolute(plan.analysisProof), "Analyse- und Stimmeinsatzreferenzbeleg fehlt");
    const bytes = await fs.readFile(plan.analysisProof);
    analysisProofSha256 = createHash("sha256").update(bytes).digest("hex");
    observedAnalysisProof = path.join(root, `../../build/live-studio/validation/${reportPrefix}-analysis-proof${path.extname(plan.analysisProof) || ".txt"}`);
    await fs.mkdir(path.dirname(observedAnalysisProof), { recursive: true });
    await fs.writeFile(observedAnalysisProof, bytes);
  }
  assert.equal(first.audioSha256, corrected.audioSha256); assert.equal(first.catalogId, corrected.catalogId);
  assert.ok(corrected.revision > first.revision); assert.equal(corrected.origin, "manual");
  const recipient = path.resolve(plan.recipientFile), folder = path.dirname(recipient);
  assert.equal(await audioIdentity(recipient), first.audioSha256);
  await fs.mkdir(control, { recursive: true });
  const work = await fs.mkdtemp(path.join(control, "studio-"));
  await require("../../scripts/verify-runtime-resources.cjs").verifyRuntimeResources(path.join(appRoot, "resources"));
  await startPackage(work, folder);
  const catalog = await page.evaluate("window.mischwerk.chooseMusicFolder()");
  assert.ok(catalog.tracks.length);
  await page.reload();
  await closeSetup();
  if (reviewReceived) {
    const received = await until(() => rampFromCatalog(recipient), "Empfangene Datei fehlt");
    assert.deepEqual(received.ramp, corrected);
    const bytesBefore = await fs.readFile(recipient);
    const decks = await verifyDecks(received.id, corrected, "corrected-visible");
    const advancedPlayback = await auditRampPlayback({ page, inspector, until, sleep, work, recipient, expected: corrected, appRoot, closeSetup });
    assert.deepEqual(await fs.readFile(recipient), bytesBefore, "Sichtprüfung verändert keine empfangene Datei");
    const result = { passed: true, actualPackagedStudio: true, recipientFile: recipient, ramp: corrected, decks, advancedPlayback, visibleWithoutDialog: true, musicUnchanged: true, automaticReferenceRequired: requireAutomatic, analysisProof: plan.analysisProof || null, observedAnalysisProof, analysisProofSha256 };
    await fs.writeFile(path.join(root, `../../build/live-studio/validation/${reportPrefix}-visible-review.json`), JSON.stringify(result, null, 2) + "\n");
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  const initial = await until(() => rampFromCatalog(recipient), "Vorhandene Empfängerkopie nicht eingelesen");
  assert.equal(initial.ramp, null); assert.equal(initial.rampIssue, null);
  await signal("studio-ready", { ready: true, recipientFile: recipient, audioSha256: first.audioSha256 });
  console.log("Vorhandene taglose Kopie eingelesen; warte auf echten Redaktionsabgleich.");
  await waitForProducerStage("first");
  await until(async () => JSON.stringify((await rampFromCatalog(recipient))?.ramp) === JSON.stringify(first), "Ordnerwächter übernimmt erste verteilte Ramp nicht", 60000);
  assert.equal(await audioIdentity(recipient), first.audioSha256);
  const initialDecks = await verifyDecks(initial.id, first, "first");
  await signal("studio-first-verified", { passed: true, recipientFile: recipient, revision: first.revision, decks: initialDecks });
  console.log("Erste verteilte Ramp mit nativen Decks geprüft; warte auf echte Korrektur.");
  await waitForProducerStage("corrected");
  await until(async () => JSON.stringify((await rampFromCatalog(recipient))?.ramp) === JSON.stringify(corrected), "Ordnerwächter übernimmt verteilte Korrektur nicht", 60000);
  assert.equal(await audioIdentity(recipient), first.audioSha256);
  const correctionDecks = await verifyDecks(initial.id, corrected, "corrected");
  const advancedPlayback = await auditRampPlayback({ page, inspector, until, sleep, work, recipient, expected: corrected, appRoot, closeSetup });
  const beforeOffline = createHash("sha256").update(await fs.readFile(recipient)).digest("hex");
  await stopPackage();
  await startPackage(work, folder);
  const offline = await until(() => rampFromCatalog(recipient), "Lokaler Katalog fehlt nach Neustart");
  assert.deepEqual(offline.ramp, corrected, "Gespeicherte Ramp bleibt ohne Cloudzugriff nutzbar");
  await verifyDecks(offline.id, corrected);
  assert.equal(createHash("sha256").update(await fs.readFile(recipient)).digest("hex"), beforeOffline, "Studio schreibt keine Musikdatei");
  const producerProof = (await manifest()).producerProof;
  let producerProofSha256 = null;
  if (!harnessSmoke) {
    assert.ok(typeof producerProof === "string" && path.isAbsolute(producerProof), "Nachweis des wirklichen Redaktionsabgleichs fehlt");
    const bytes = await fs.readFile(producerProof);
    producerProofSha256 = createHash("sha256").update(bytes).digest("hex");
    await fs.writeFile(path.join(root, `../../build/live-studio/validation/${reportPrefix}-producer-proof.json`), bytes);
  }
  const proof = { passed: true, harnessSmoke, actualPackagedStudio: true, recipientFile: recipient, firstRamp: first,
    correctedRamp: corrected, nativeDecks: initialDecks, correctionDecks, advancedPlayback, initialUntaggedCopy: true,
    actualFolderWatcher: true, offlineRampCacheRestart: true, accountBoundaryIsolated: true,
    offlineFirebaseSignInProven: false, studioDidNotWriteMusic: true,
    producerProof: producerProof || null, producerProofSha256, automaticReferenceRequired: requireAutomatic,
    analysisProof: plan.analysisProof || null, observedAnalysisProof, analysisProofSha256, recognitionAccuracyProven: false };
  await signal("studio-corrected-verified", proof);
  await fs.mkdir(path.join(root, "../../build/live-studio/validation"), { recursive: true });
  await fs.writeFile(path.join(root, `../../build/live-studio/validation/${harnessSmoke ? "ramp-integration-harness-smoke" : reportPrefix + "-results"}.json`), JSON.stringify(proof, null, 2) + "\n");
  console.log(JSON.stringify(proof, null, 2));
}
main().catch(async error => {
  console.error(error.stack);
  if (page) {
    try { console.error("Isolierter Ramp-Prüfstatus:", await page.evaluate("({native:globalThis.rampNativeStatus,decks:studio.playback.decks,status:[...document.querySelectorAll('.deck-status')].map(element=>element.textContent)})")); }
    catch (diagnostic) { console.error(diagnostic.message); }
  }
  process.exitCode = 1;
}).finally(stopPackage);
