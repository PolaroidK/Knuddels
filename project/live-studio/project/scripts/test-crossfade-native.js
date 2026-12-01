"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { once } = require("node:events");
const net = require("node:net");
const readline = require("node:readline");
const root = path.resolve(__dirname, "..");
if (!process.versions.electron) {
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const result = spawnSync(require("electron"), [__filename], { cwd: root, env, windowsHide: true, stdio: "inherit" });
  if (result.error) throw result.error; process.exit(result.status ?? 1);
}
const { app, BrowserWindow, ipcMain } = require("electron");
const workRoot = path.join(root, "..", "../../build/live-studio", "test-work"); fs.mkdirSync(workRoot, { recursive: true });
const work = fs.mkdtempSync(path.join(workRoot, "native-fade-"));
app.setPath("userData", path.join(work, "profile")); app.disableHardwareAcceleration();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let engine, win, listener, socket;
async function main() {
  const ffmpeg = path.join(root, "..", "../../build/live-studio", "ffmpeg-runtime", "ffmpeg.exe");
  const files = [1000, 2000].map(frequency => {
    const file = path.join(work, frequency + ".wav");
    const result = spawnSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=${frequency}:sample_rate=44100:duration=5`,
      "-af", frequency === 2000 ? "adelay=1000:all=1" : "anull", "-ac", "2", "-c:a", "pcm_f32le", "-y", file], { windowsHide: true });
    assert.equal(result.status, 0); return file;
  });
  fs.writeFileSync(path.join(work, "preload.cjs"), "const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('testFade',{start:()=>ipcRenderer.invoke('fixture:fade')});");
  await app.whenReady();
  win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true,
    backgroundThrottling: false, preload: path.join(work, "preload.cjs") } });
  await win.loadURL("data:text/html,<title>Versteckter Audiotest</title>");
  const pending = new Map(), ended = new Map(); let ready = false, number = 0, failure;
  engine = spawn(path.join(root, "..", "../../build/live-studio", "audio-engine", "Mischwerk.AudioEngine.exe"), [], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  readline.createInterface({ input: engine.stdout }).on("line", line => {
    const message = JSON.parse(line);
    if (message.type === "ready") ready = true;
    if (message.type === "result") { pending.get(message.id)?.resolve(message.result); pending.delete(message.id); }
    if (message.type === "error") { pending.get(message.id)?.reject(new Error(message.message)); pending.delete(message.id); }
    if (message.type === "crossfade-ended") ended.set(message.fadeId, message);
  });
  engine.on("error", error => { failure = error; });
  const send = (action, values = {}) => new Promise((resolve, reject) => {
    const id = String(++number); pending.set(id, { resolve, reject }); engine.stdin.write(JSON.stringify({ id, action, ...values }) + "\n");
  });
  const wait = async predicate => { const deadline = Date.now() + 10000; while (!predicate()) { if (failure) throw failure; if (Date.now() > deadline) throw new Error("Der native Audiotest antwortet nicht."); await sleep(20); } };
  await wait(() => ready);
  const chunks = [];
  listener = net.createServer(client => { socket = client; client.on("data", chunk => chunks.push(chunk)); });
  listener.listen(0, "127.0.0.1"); await once(listener, "listening");
  await send("broadcast-attach", { host: "127.0.0.1", port: listener.address().port });
  await send("load", { deck: "A", path: files[0], normalizationGain: 1 });
  await send("load", { deck: "B", path: files[1], normalizationGain: 1 });
  for (const deck of ["A", "B"]) await send("volume", { deck, value: 0 });
  await send("play", { deck: "A" }); await sleep(400);
  ipcMain.handle("fixture:fade", () => send("crossfade", { outgoing: "A", incoming: "B", durationMs: 1000, cueIn: 1, startAt: 1, fadeId: "hidden-test" }));
  const requestedAt = Date.now();
  const scheduled = await win.webContents.executeJavaScript("window.testFade.start()");
  assert.ok(Date.parse(scheduled.startedAtUtc) > requestedAt + 300, "der native Übergang wird vorbereitet und beginnt erst am geplanten Punkt");
  await wait(() => ended.has("hidden-test")); await sleep(300);
  await send("broadcast-detach"); await sleep(100);
  const pcm = Buffer.concat(chunks); const frameCount = Math.floor(pcm.length / 8), windowFrames = 220, points = [];
  for (let start = 0; start + windowFrames <= frameCount; start += windowFrames) {
    let power = 0, aSin = 0, aCos = 0, bSin = 0, bCos = 0;
    for (let i = 0; i < windowFrames; i++) {
      const sample = pcm.readFloatLE((start + i) * 8); power += sample * sample;
      const phase = Math.PI * 2 * i / 44100;
      aSin += sample * Math.sin(phase * 1000); aCos += sample * Math.cos(phase * 1000);
      bSin += sample * Math.sin(phase * 2000); bCos += sample * Math.cos(phase * 2000);
    }
    const a = 2 * Math.hypot(aSin, aCos) / windowFrames, b = 2 * Math.hypot(bSin, bCos) / windowFrames;
    points.push({ time: (start + windowFrames / 2) / 44100, rms: Math.sqrt(power / windowFrames), a, b, p: Math.atan2(b, a) * 2 / Math.PI });
  }
  const baselineLevels = points.filter(point => point.a > .04 && point.b < .0001).map(point => point.rms).sort((a, b) => a - b);
  const baseline = baselineLevels[Math.floor(baselineLevels.length / 2)];
  const firstAudible = points.findIndex(point => point.rms >= baseline * .01);
  const lastAudible = points.findLastIndex(point => point.rms >= baseline * .01);
  let longestSilentWindows = 0;
  let silentWindows = 0;
  for (const point of points.slice(firstAudible, lastAudible + 1)) {
    silentWindows = point.rms < baseline * .01 ? silentWindows + 1 : 0;
    longestSilentWindows = Math.max(longestSilentWindows, silentWindows);
  }
  const measuredGapMs = longestSilentWindows * windowFrames * 1000 / 44100;
  assert.ok(firstAudible >= 0 && lastAudible > firstAudible);
  assert.ok(measuredGapMs < 100, `Gemessene Stille zwischen hörbaren PCM-Blöcken: ${measuredGapMs} ms`);
  const transition = points.filter(point => point.p > .05 && point.p < .95 && point.rms > .02);
  assert.ok(points.find(point => point.b > .01)?.time > .8, "das nächste Deck wird vor dem geplanten Zeitpunkt weder hörbar noch vorgespult");
  assert.ok(transition.length > 25, "der tatsächliche PCM-Sendeausgang enthält die Überblendung");
  const average = values => values.reduce((a, b) => a + b, 0) / values.length;
  const meanTime = average(transition.map(point => point.time)), meanProgress = average(transition.map(point => point.p));
  const slope = transition.reduce((sum, point) => sum + (point.time - meanTime) * (point.p - meanProgress), 0)
    / transition.reduce((sum, point) => sum + (point.time - meanTime) ** 2, 0);
  const measuredMs = 1000 / slope;
  const deviations = transition.map(point => 20 * Math.log10(point.rms / baseline));
  const minimum = Math.min(...deviations), maximum = Math.max(...deviations);
  assert.ok(minimum >= -1.5 && maximum <= 1.5, `Summenpegel: ${minimum} bis ${maximum} dB`);
  assert.ok(Math.abs(measuredMs - 1000) < 10, `Gemessene Dauer: ${measuredMs} ms`);
  assert.ok(Math.abs(ended.get("hidden-test").durationMs - 1000) < 1000 / 44100);
  assert.equal(win.isVisible(), false);

  // Bereits in der Aufnahme enthaltene Blenden dürfen nicht nochmals abgesenkt werden.
  await send("unload", { deck: "A" }); await send("unload", { deck: "B" });
  await send("load", { deck: "A", path: files[0] }); await send("load", { deck: "B", path: files[1] });
  for (const deck of ["A", "B"]) await send("volume", { deck, value: 0 });
  chunks.length = 0;
  await send("broadcast-attach", { host: "127.0.0.1", port: listener.address().port });
  await send("play", { deck: "A" });
  await sleep(200);
  const restartedPcm = Buffer.concat(chunks);
  let restartedPower = 0;
  for (let frame = 0; frame < Math.floor(restartedPcm.length / 8); frame++) restartedPower += restartedPcm.readFloatLE(frame * 8) ** 2;
  assert.ok(Math.sqrt(restartedPower / Math.max(1, Math.floor(restartedPcm.length / 8))) > .04,
    "ein zuvor ausgeblendetes Deck muss beim erneuten Start sofort wieder hörbar sein");
  chunks.length = 0;
  await send("crossfade", { outgoing: "A", incoming: "B", durationMs: 400, cueIn: 1,
    naturalOutgoing: true, naturalIncoming: true, fadeId: "natural-curves" });
  await wait(() => ended.has("natural-curves"));
  await send("broadcast-detach"); await sleep(50);
  const naturalPcm = Buffer.concat(chunks);
  const naturalLevels = [];
  for (let start = 4410; start + windowFrames <= Math.min(naturalPcm.length / 8, 13230); start += windowFrames) {
    let aSin = 0, aCos = 0, bSin = 0, bCos = 0;
    for (let i = 0; i < windowFrames; i++) {
      const sample = naturalPcm.readFloatLE((start + i) * 8), phase = Math.PI * 2 * i / 44100;
      aSin += sample * Math.sin(phase * 1000); aCos += sample * Math.cos(phase * 1000);
      bSin += sample * Math.sin(phase * 2000); bCos += sample * Math.cos(phase * 2000);
    }
    naturalLevels.push([2 * Math.hypot(aSin, aCos) / windowFrames, 2 * Math.hypot(bSin, bCos) / windowFrames]);
  }
  const referenceAmplitude = average(points.filter(point => point.a > .04 && point.b < .0001).map(point => point.a));
  assert.ok(naturalLevels.length > 10);
  for (const deck of [0, 1]) assert.ok(Math.abs(20 * Math.log10(average(naturalLevels.map(level => level[deck])) / referenceAmplitude)) < .2,
    "die nativen Kurven erhalten den Originalpegel bei bereits natürlicher Blende");

  // Nach einem bewusst leeren Live-Start darf das erste freie Deck ohne Vorgänger senden.
  await send("unload", { deck: "A" });
  await send("unload", { deck: "B" });
  chunks.length = 0;
  await send("load", { deck: "B", path: files[1] });
  await send("volume", { deck: "B", value: 0 });
  await send("broadcast-attach", { host: "127.0.0.1", port: listener.address().port });
  await send("crossfade", { outgoing: "A", incoming: "B", durationMs: 10, cueIn: 1, cueOut: 0, fadeId: "empty-live-start" });
  await wait(() => ended.has("empty-live-start"));
  await sleep(300);
  await send("broadcast-detach");
  await sleep(100);
  const latePcm = Buffer.concat(chunks);
  let latePower = 0;
  const lateFrames = Math.floor(latePcm.length / 8);
  for (let frame = 0; frame < lateFrames; frame++) latePower += latePcm.readFloatLE(frame * 8) ** 2;
  const lateRms = Math.sqrt(latePower / lateFrames);
  assert.ok(lateRms > .02, "der erste spät hinzugefügte Titel liefert echtes Sendesignal trotz leerem Vorgängerdeck");
  console.log(JSON.stringify({ actualNativePcmMeasured: true, localOutputMuted: true, hiddenWindow: true,
    requestedDurationMs: 1000, measuredDurationMs: measuredMs, measuredGapMs, minimumDeviationDb: minimum, maximumDeviationDb: maximum,
    nativeEndEventDurationMs: ended.get("hidden-test").durationMs, incomingLeadingSilenceSkipped: true,
    firstTrackAfterEmptyLiveStartAudible: true, lateTrackRms: lateRms, scheduledStartRespected: true,
    naturalCurvesKeepOriginalGain: true, fadedDeckRestartAudible: true }, null, 2));
}
main().then(async () => { engine?.stdin.end(); if (engine) await once(engine, "exit"); socket?.destroy(); listener?.close(); win?.destroy(); app.exit(0); })
  .catch(error => { console.error(error.stack); engine?.kill(); socket?.destroy(); listener?.close(); win?.destroy(); app.exit(1); });
