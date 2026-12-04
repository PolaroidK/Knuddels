"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const { EventEmitter } = require("node:events");
const filename = path.resolve(__dirname, "../../../src/main.js");
const sourceRequire = createRequire(filename), handlers = new Map(), commands = [];
const scanWorkerOptions = [];
let windowOptions;
class ScanWorker extends EventEmitter {
  constructor(_filename, options) {
    super();
    this.threadId = 1;
    scanWorkerOptions.push(options);
    setImmediate(() => this.emit("message", { type: "complete", result: { tracks: [], skipped: 0 } }));
  }
  postMessage() {}
}
class TestWindow {
  constructor(options) { windowOptions = options; this.webContents = { setWindowOpenHandler() {} }; }
  on() {} loadFile() {} static getAllWindows() { return []; }
}
const electron = {
  app: { setName() {}, getPath() { return process.cwd(); }, setPath() {}, commandLine: { getSwitchValue() { return ""; } }, requestSingleInstanceLock() { return true; }, on() {},
    whenReady() { return new Promise(() => {}); }, isPackaged: false },
  BrowserWindow: TestWindow, ipcMain: { handle(name, callback) { handlers.set(name, callback); } },
};
const context = require("../../hilfen/main-runtime.fixture.cjs").createMainRuntimeFixture(filename, { require: name => name === "electron" ? electron
    : name === "node:worker_threads" ? { Worker: ScanWorker } : sourceRequire(name),
  __dirname: path.dirname(filename), process, Buffer, setTimeout, clearTimeout, commands });
vm.runInContext(`
  let testReads = 0;
  let testSettings = { microphone: { deviceId: 'synthetic-device', volume: 1.5, ducking: .45, voiceProfile: 'radio', hotkey: 'F9' } };
  settingsStore = { async read() { testReads++; return testSettings; }, async save(update) { testSettings = {...testSettings,...update}; return testSettings; } };
  audioEngine = {}; audioEngineReady = Promise.resolve();
  sendAudioCommand = async command => { commands.push({...command}); return {}; };
  recordTrackPlayed = async () => ({ saved: true, playedAt: 1 });
  mediaFiles.set('first','fixture-first.mp3'); mediaFiles.set('second','fixture-second.mp3');
  jingleFiles.set('intro','fixture-intro.wav');
  audioMetadata.set('fixture-first.mp3',{audioAnalysis:{normalizationGain:.25,version:1,duration:10,cueIn:1,cueOut:9}});
  globalThis.testReads = () => testReads;
  globalThis.setAnalysisWorker = worker => analysisWorkers.set('fixture-cache', worker);
  globalThis.clearAnalysis = () => audioMetadata.delete('fixture-first.mp3');
  globalThis.scanForTest = () => scanMusicFolder('fixture-folder', 'rescan-test', () => {});
  globalThis.makeTestWindow = createWindow;
  globalThis.defaultMicrophoneForTest = () => sanitizeMicrophoneSettings();
  globalThis.configureCloudMicrophoneTest = snapshot => {
    firebaseProfileClientPromise = Promise.resolve({
      async loadProfile() { return snapshot; }, async loadDjAccess() { return null; },
    });
    testSettings.microphone = { deviceId: 'missing-local-device', volume: 1, ducking: .45, hotkey: 'F9' };
    sendAudioCommand = async command => {
      commands.push({...command});
      throw new Error('Das Mikrofon konnte nicht gestartet werden.');
    };
  };
`, context, { filename });
const invoke = async (name, input) => {
  const result = await handlers.get(name)({ sender: {} }, input);
  if (result?.mischwerkUserError) throw new Error(result.mischwerkUserError);
  return result;
};
test("Die Audiobrücke trennt Abhöre und Stream und leitet native Blenden weiter", async () => {
  assert.equal(context.defaultMicrophoneForTest().deviceId, "system-default", "ohne gespeicherte Gerätewahl wird das Windows-Standardmikrofon verwendet");
  const saved = await invoke("settings:load-microphone");
  assert.equal(saved.duckingDb, -14);
  assert.equal(saved.noiseReduction, "medium");
  assert.equal(handlers.has("settings:load-auto-dj-live"), false);
  assert.equal(handlers.has("settings:save-auto-dj-live"), false);
  const reads = context.testReads();
  await invoke("audio:command", { action: "microphone-start" });
  await invoke("audio:command", { action: "microphone-stop" });
  await invoke("audio:command", { action: "microphone-start" });
  assert.equal(context.testReads(), reads, "Sprechtastendrücke lesen keine Einstellungsdatei mehr");
  const savedMicrophone = await invoke("settings:save-microphone", { deviceId: "synthetic-device", volume: .5, duckingDb: -20, voiceProfile: "natural", noiseReduction: "strong", hotkey: "F8" });
  assert.equal(savedMicrophone.noiseReduction, "strong");
  for (const { hotkey } of require("../../hilfen/microphone-hotkeys.json")) {
    const saved = await invoke("settings:save-microphone", { ...savedMicrophone, hotkey });
    assert.equal(saved.hotkey, hotkey, "Der tatsächliche Speicherhandler erhält jede Sprechtaste");
    await invoke("audio:command", { action: "microphone-hotkey" });
    assert.equal(commands.at(-1).hotkey, hotkey, "Die Engine erhält die gespeicherte Belegung");
  }
  const prepare = commands.findLast(command => command.action === "microphone-prepare");
  assert.equal(prepare.voiceProfile, "natural"); assert.equal(prepare.duckingDb, -20);
  assert.equal(prepare.noiseReduction, "strong");
  await invoke("audio:command", { action: "load", deck: "A", trackId: "first" });
  assert.equal(commands.findLast(command => command.action === "load").normalizationGain, 1,
    "eine gespeicherte Lautheitsanalyse darf den ursprünglichen Titelpegel nicht absenken");
  const prioritized = await invoke("audio:command", { action: "analysis-prioritize", trackId: "first" });
  assert.equal(prioritized.audioAnalysis.normalizationGain, .25, "die Analyse des ersten Live-Titels kann vor dem Start bevorzugt werden");
  context.clearAnalysis();
  let prioritizedPath = null;
  context.setAnalysisWorker({ postMessage(message) { prioritizedPath = message.path; } });
  const priorityStart = Date.now();
  await invoke("audio:command", { action: "analysis-prioritize", trackId: "first", waitMs: 35 });
  assert.equal(prioritizedPath, "fixture-first.mp3");
  assert.ok(Date.now() - priorityStart < 250, "Analyse-Timeout begrenzt die Wartezeit auf den angeforderten kurzen Wert");
  await invoke("queue:save", ["first"]);
  await context.scanForTest();
  assert.equal(scanWorkerOptions.at(-1).workerData.prioritizedAnalysisPath, "fixture-first.mp3",
    "der nächste Analyse-Worker erhält nach einem Neuscan den priorisierten Warteschlangentitel");
  const libraryWorkerSource = fs.readFileSync(path.resolve(__dirname, "../../../src/library-worker.js"), "utf8");
  assert.match(libraryWorkerSource,
    /prioritizedAnalysisPath = workerData\.prioritizedAnalysisPath \|\| null/,
    "der Worker startet seine Analyse mit dem übergebenen Vorrangpfad");
  assert.match(libraryWorkerSource,
    /analysisQueue\.findIndex\(track => track\.path === prioritizedAnalysisPath\)/,
    "der Worker zieht den übergebenen Warteschlangentitel an den Anfang der Analysequeue");
  const loadStart = Date.now();
  await invoke("audio:command", { action: "load", deck: "A", trackId: "first", preferAnalysis: true });
  assert.ok(Date.now() - loadStart < 250, "Deckladen wartet auch mit ausstehender Analyse nicht auf deren Abschluss");
  await invoke("audio:command", { action: "load", deck: "B", trackId: "second" });
  assert.equal(commands.findLast(command => command.action === "load").normalizationGain, 1, "auch ungeprüfte Titel starten mit Originalpegel");
  await invoke("audio:command", { action: "crossfade", outgoing: "A", incoming: "B", fadeId: "test", durationMs: 500, cueIn: 1, cueOut: 9 });
  const fade = commands.findLast(command => command.action === "crossfade");
  assert.equal(fade.cueIn, 1); assert.equal(fade.cueOut, 9); assert.equal(fade.durationMs, 500);
  await invoke("audio:command", { action: "crossfade", outgoing: "A", incoming: "B", fadeId: "without-cues", durationMs: 500 });
  assert.equal(Object.hasOwn(commands.findLast(command => command.action === "crossfade"), "cueOut"), false,
    "ohne Cue-Vorgabe bestimmt die Audio-Engine die verbleibende Dateidauer");
  await invoke("audio:command", { action: "volume", deck: "A", value: 0, streamValue: 1 });
  const volume = commands.findLast(command => command.action === "volume");
  assert.equal(volume.value, 0); assert.equal(volume.streamValue, 1);
  await invoke("audio:command", { action: "crossfade", outgoing: "A", incoming: "B", durationMs: 3000,
    cueIn: 1, cueOut: 10, startAt: 7, naturalOutgoing: true, naturalIncoming: true, fadeId: "scheduled-natural" });
  const scheduled = commands.findLast(command => command.action === "crossfade");
  assert.equal(scheduled.startAt, 7); assert.equal(scheduled.naturalOutgoing, true); assert.equal(scheduled.naturalIncoming, true);
  await invoke("audio:command", { action: "volume", deck: "A", value: 0 });
  assert.equal(Object.hasOwn(commands.findLast(command => command.action === "volume"), "streamValue"), false,
    "ein reiner Abhörbefehl ändert keine Sendeeinstellung");
  await invoke("audio:command", { action: "play", deck: "A", streamFade: true });
  assert.equal(commands.findLast(command => command.action === "play").streamFade, false,
    "die erste Live-Wiedergabe wird nicht zusätzlich abgesenkt");
  const normalizationCommands = commands.filter(command => command.action === "normalization").length;
  await invoke("audio:command", { action: "normalization", deck: "A", value: .8 });
  assert.equal(commands.filter(command => command.action === "normalization").length, normalizationCommands,
    "Analyseergebnisse dürfen einen laufenden nativen Deckpegel nicht nachregeln");
  await assert.rejects(invoke("audio:command", { action: "crossfade", outgoing: "A", incoming: "A", fadeId: "bad" }));
  await invoke("settings:save-microphone", { deviceId: "", duckingDb: -14 });
  assert.equal(commands.at(-1).action, "microphone-release", "explizites Entfernen der Geräteauswahl schließt das Aufnahmegerät");
  context.makeTestWindow(); assert.equal(windowOptions.webPreferences.backgroundThrottling, false);
  await invoke("audio:command", {action:"jingle-prepare",trackId:"intro"});
  assert.equal(commands.at(-1).path,"fixture-intro.wav");
  assert.equal(commands.at(-1).normalizationGain,1);
  await invoke("audio:command", {action:"jingle-monitor",muted:true});
  assert.deepEqual(JSON.parse(JSON.stringify(commands.at(-1))),{action:"jingle-monitor",muted:true});
  await assert.rejects(invoke("audio:command", {action:"jingle-monitor",muted:"true"}));
  await invoke("audio:command", {action:"jingle-play",trackId:"intro",playbackId:"show-token"});
  assert.equal(commands.at(-1).playbackId,"show-token");
  assert.equal(commands.at(-1).monitorMuted,true,"Jingle-Stummschaltung bleibt bei einem Neustart der Engine wirksam");
  await invoke("audio:command", {action:"load",deck:"B",trackId:"second",onlyIfIdle:true});
  assert.equal(commands.at(-1).onlyIfIdle,true,"Deckschutz erreicht die native Audioengine");
  await assert.rejects(invoke("audio:command", {action:"jingle-play",trackId:"intro",playbackId:"bad\n"}));
  await invoke("audio:command", {action:"music-fade",value:0,durationMs:350,fadeId:"end-token"});
  assert.deepEqual(JSON.parse(JSON.stringify(commands.at(-1))),{action:"music-fade",value:0,durationMs:350,fadeId:"end-token"});
  await invoke("audio:command", {action:"broadcast-detach",drain:true});
  assert.equal(commands.at(-1).drain,true);
  const cloudSnapshot = sourceRequire('./cloud-profile-data').createCloudProfileSnapshot('Mikrofonprüfung', {
    microphone: { volume: .75, duckingDb: -18, voiceProfile: 'natural', hotkey: 'F8' },
  }, {}, []);
  context.configureCloudMicrophoneTest(cloudSnapshot);
  const commandsBeforeProfile = commands.length;
  const cloudProfile = await invoke('cloud:load-profile');
  assert.equal(cloudProfile.profileName, 'Mikrofonprüfung', 'Cloudprofil lädt trotz nicht verfügbarem lokalem Mikrofon');
  assert.equal(commands.length, commandsBeforeProfile, 'Profilsynchronisation öffnet kein Aufnahmegerät');
  const restoredMicrophone = await invoke('settings:load-microphone');
  assert.equal(restoredMicrophone.deviceId, 'missing-local-device', 'lokale Gerätewahl bleibt erhalten');
  assert.equal(restoredMicrophone.volume, .75);
  assert.equal(restoredMicrophone.hotkey, 'F8', 'Cloud-Mikrofoneinstellungen werden weiterhin übernommen');
  context.configureCloudMicrophoneTest({ ...cloudSnapshot, version: -1 });
  await assert.rejects(invoke('cloud:load-profile'), /Cloudprofil/, 'ungültige Cloudprofile bleiben ein echter Profilfehler');
  console.log(JSON.stringify({ actualMainHandlers: true, noSettingsIoPerTalkPress: true, voiceProfileSaved: true,
    duckingDbMigrated: true, originalTrackLevelPreserved: true, nativeFadeCuesForwarded: true,
    analysisPriorityIsBounded: true, rescanPreservesQueueAnalysisPriority: true, deckLoadDoesNotWaitForAnalysis: true,
    monitorAndStreamRemainSeparate: true, removingDeviceClosesCapture: true, backgroundThrottlingDisabled: true }, null, 2));
});
