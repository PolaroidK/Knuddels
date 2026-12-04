"use strict";
// Verlangt das Benötigte selbst (siehe tests/hilfen/voraussetzungen.cjs).
require("node:test").before(() => { const v = require("../../hilfen/voraussetzungen.cjs"); v.audioEngine(); v.testTools(); });
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const readline = require("node:readline");
const { spawn, spawnSync } = require("node:child_process");
const { once } = require("node:events");
const { BroadcastSession } = require("../../../src/broadcast");
const { formatBroadcastMetadata } = require("../../../src/broadcast-metadata");

if (process.platform !== "win32") throw new Error("Der Icecast-Laufzeittest benötigt Windows und WASAPI.");

const root = path.resolve(__dirname, "../../..");
const mountpoint = "/dj50";
const sourcePassword = "mischwerk-local-test-pass";
const adminPassword = "mischwerk-local-admin-pass";
const workRoot = path.join(root, "../../build/live-studio", "test-work");
fs.mkdirSync(workRoot, { recursive: true });
const fixtureDirectory = fs.mkdtempSync(path.join(workRoot, "icecast-runtime-"));
const audioEnginePath = path.join(root, "../../build/live-studio", "audio-engine", "Mischwerk.AudioEngine.exe");
const ffmpegPath = path.join(root, "../../build/live-studio", "ffmpeg-runtime", "ffmpeg.exe");
const trackPath = path.join(fixtureDirectory, "Mischwerk Testtitel.mp3");
const statuses = [];
const listenerStates = [];
const pending = new Map();
let requestNumber = 0;
let engineStatus;
let engineFailure;
let audioEngine;
let icecastProcess;
let session;
let configPath;

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function getFreePort() {
  const server = net.createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function makeLocalConfig(template, port) {
  const listenSocket = /<listen-socket>\s*<port>\d+<\/port>[\s\S]*?<\/listen-socket>/;
  if (!listenSocket.test(template)) throw new Error("Die Icecast-Konfiguration enthält keinen aktiven Listener.");

  const config = template.replace(listenSocket, (block) => {
    const portLine = block.match(/<port>\d+<\/port>/)?.[0];
    if (!portLine) throw new Error("Der aktive Icecast-Listener hat keinen Port.");
    let nextBlock = block.replace(portLine, `<port>${port}</port>`);
    nextBlock = nextBlock.replace(/<!--\s*<bind-address>[^<]*<\/bind-address>\s*-->/, "<bind-address>127.0.0.1</bind-address>");
    if (!nextBlock.includes("<bind-address>")) nextBlock = nextBlock.replace("</listen-socket>", "<bind-address>127.0.0.1</bind-address>\n</listen-socket>");
    return nextBlock;
  })
    .replace(/<source-password>[\s\S]*?<\/source-password>/, `<source-password>${sourcePassword}</source-password>`)
    .replace(/<admin-password>[\s\S]*?<\/admin-password>/, `<admin-password>${adminPassword}</admin-password>`);
  // Der Windows-Testbuild kennt seinen Standard-Alias ISO8859-1 nicht.
  // Die isolierte Ausgabe erhält deshalb eine ausdrücklich unterstützte Kodierung.
  return config.replace('</icecast>', `<mount type="normal"><mount-name>${mountpoint}</mount-name><charset>UTF-8</charset></mount></icecast>`);
}

function sendAudio(action, values = {}) {
  if (!audioEngine || audioEngine.exitCode !== null) throw new Error("Der Audio-Hilfsprozess läuft nicht.");
  const id = "icecast-runtime-" + (++requestNumber);
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error("Der Audio-Hilfsprozess hat nicht rechtzeitig geantwortet."));
    }, 6000);
    pending.set(id, {
      resolve: (value) => { clearTimeout(timeout); resolve(value); },
      reject: (error) => { clearTimeout(timeout); reject(error); },
    });
    audioEngine.stdin.write(JSON.stringify({ id, action, ...values }) + "\n");
  });
}

async function startAudioEngine() {
  audioEngine = spawn(audioEnginePath, [], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  const lines = readline.createInterface({ input: audioEngine.stdout });
  lines.on("line", (line) => {
    try {
      const message = JSON.parse(line);
      if (message.type === "status") engineStatus = message;
      if (message.type === "result" && pending.has(message.id)) {
        pending.get(message.id).resolve(message.result);
        pending.delete(message.id);
      }
      if (message.type === "error" && pending.has(message.id)) {
        pending.get(message.id).reject(new Error(message.message));
        pending.delete(message.id);
      }
      if (message.type === "error" && !message.id) engineFailure = new Error(message.message);
      if (message.type === "ready") engineStatus = { ...engineStatus, ready: true };
    } catch {
      engineFailure = new Error("Der Audio-Hilfsprozess lieferte eine ungültige Statusmeldung.");
    }
  });
  audioEngine.stderr.on("data", (chunk) => {
    if (chunk.length) engineFailure = new Error("Der Audio-Hilfsprozess meldete einen Fehler.");
  });
  audioEngine.on("error", (error) => { engineFailure = error; });
  audioEngine.on("exit", (code) => {
    if (code !== 0 && code !== null) engineFailure = new Error("Der Audio-Hilfsprozess wurde unerwartet beendet.");
  });
  await waitUntil(() => engineStatus?.ready, 15000, "Der Audio-Hilfsprozess wurde nicht bereit.");
  await waitUntil(() => engineStatus?.decks?.length === 2, 5000, "Der Audio-Hilfsprozess meldet keine zwei Decks.");
}

async function stopAudioEngine() {
  const child = audioEngine;
  audioEngine = null;
  if (!child || child.exitCode !== null) return;
  child.stdin.end();
  await Promise.race([once(child, "exit"), delay(5000)]);
  if (child.exitCode === null) child.kill();
}

async function waitUntil(predicate, timeoutMs, message) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (engineFailure) throw engineFailure;
    if (await predicate()) return;
    await delay(50);
  }
  throw new Error(message);
}

async function startIcecast(executable, serverRoot, localConfigPath) {
  const child = spawn(executable, ["-c", localConfigPath], { cwd: serverRoot, stdio: "ignore", windowsHide: true });
  child.once("error", (error) => { child.startError = error; });
  icecastProcess = child;
  return child;
}

async function stopIcecast() {
  const child = icecastProcess;
  icecastProcess = null;
  if (!child || child.exitCode !== null) return;
  child.kill();
  await Promise.race([once(child, "exit"), delay(3000)]);
  if (child.exitCode === null) child.kill("SIGKILL");
}

async function fetchStatus(port) {
  const response = await fetch(`http://127.0.0.1:${port}/status-json.xsl`, { signal: AbortSignal.timeout(1200) });
  if (!response.ok) throw new Error(`Icecast lieferte Status HTTP ${response.status}.`);
  return response.json();
}

function findMount(report, port) {
  let sources = report.icestats?.source || [];
  if (!Array.isArray(sources)) sources = [sources];
  return sources.find((source) => source?.listenurl === `http://127.0.0.1:${port}${mountpoint}`);
}

function getMountTitle(source) {
  return source?.metadata?.x_icy_title || source?.playlist?.trackList?.track?.title || source?.title || "";
}

function connectListener(port, withMetadata = false) {
  return new Promise((resolve, reject) => {
    const state = { bytes: 0, chunks: [], status: null, response: null, titles: [] };
    const request = http.get(`http://127.0.0.1:${port}${mountpoint}`, { headers: withMetadata ? { 'Icy-MetaData': '1' } : {} }, (response) => {
      state.status = response.statusCode;
      state.response = response;
      let pending = Buffer.alloc(0);
      const interval = Number(response.headers['icy-metaint']);
      state.metadataInterval = interval;
      let audioRemaining = interval;
      response.on("data", (chunk) => {
        state.bytes += chunk.length;
        if (state.bytes <= 2 * 1024 * 1024) state.chunks.push(chunk);
        if (!withMetadata || !(interval > 0)) return;
        pending = Buffer.concat([pending,chunk]);
        while (pending.length) {
          if (audioRemaining > 0) {
            const consumed = Math.min(audioRemaining,pending.length);
            audioRemaining -= consumed; pending = pending.subarray(consumed);
            if (audioRemaining > 0 || !pending.length) return;
          }
          const length = pending[0]*16;
          if (pending.length < length+1) return;
          const metadata = pending.subarray(1,length+1).toString('utf8');
          const title = metadata.match(/StreamTitle='(.*?)';/)?.[1];
          if (title) state.titles.push(title);
          pending = pending.subarray(length+1); audioRemaining = interval;
        }
      });
      response.on("error", () => {});
      listenerStates.push(state);
      resolve(state);
    });
    request.once("error", reject);
  });
}

async function measureListenerAudio(listener) {
  const decoder = spawn(ffmpegPath, ["-nostdin", "-hide_banner", "-loglevel", "error",
    "-f", "mp3", "-i", "pipe:0", "-f", "f32le", "-ac", "1", "-ar", "44100", "pipe:1"],
  { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  const chunks = [];
  decoder.stdout.on("data", chunk => chunks.push(chunk));
  decoder.stdin.on("error", () => {});
  decoder.stdin.end(Buffer.concat(listener.chunks));
  const [code] = await once(decoder, "exit");
  assert.equal(code, 0, "die beim Hörer angekommenen MP3-Daten lassen sich decodieren");
  const pcm = Buffer.concat(chunks);
  let sum = 0, peak = 0;
  for (let index = 0; index + 4 <= pcm.length; index += 4) {
    const sample = pcm.readFloatLE(index);
    sum += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  const rms = Math.sqrt(sum / Math.max(1, pcm.length / 4));
  assert.ok(peak > .02 && rms > .01, "der Hörer empfängt den Testton statt ausschließlich codierter Stille");
  return { peak, rms, seconds: pcm.length / 4 / 44100 };
}

async function main() {
  const bundledTestServer = path.join(root, "../../build/live-studio", "test-tools", "icecast-test", "server", "bin", "icecast.exe");
  const executableInput = process.env.ICECAST_TEST_EXE || bundledTestServer;
  if (!fs.existsSync(executableInput)) throw new Error("Die lokale Icecast-Testinstanz fehlt. Setze ICECAST_TEST_EXE auf Icecast.exe.");
  const executable = path.resolve(executableInput);
  if (!fs.existsSync(executable)) throw new Error("Die angegebene Icecast.exe wurde nicht gefunden.");
  if (!fs.existsSync(audioEnginePath)) throw new Error("Führe zuerst npm run audio:publish aus.");
  if (!fs.existsSync(ffmpegPath)) throw new Error("Führe zuerst npm run ffmpeg:prepare aus.");

  const serverRoot = path.dirname(path.dirname(executable));
  const templatePath = path.join(serverRoot, "icecast.xml");
  if (!fs.existsSync(templatePath)) throw new Error("Neben Icecast.exe fehlt die Standarddatei icecast.xml.");

  const port = await getFreePort();
  configPath = path.join(serverRoot, `icecast-mischwerk-runtime-${crypto.randomUUID()}.xml`);
  fs.writeFileSync(configPath, makeLocalConfig(fs.readFileSync(templatePath, "utf8"), port), "utf8");
  const version = spawnSync(executable, ["-v"], { cwd: serverRoot, encoding: "utf8", windowsHide: true });
  const serverVersion = `${version.stdout || ""}\n${version.stderr || ""}`.match(/Icecast\s+([0-9]+\.[0-9]+\.[0-9]+)/i)?.[1] || "unbekannt";

  try {
  const ffmpeg = spawn(ffmpegPath, [
    "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100",
    "-t", "60", "-ac", "2", "-codec:a", "libmp3lame", "-q:a", "8", "-y", trackPath,
  ], { stdio: "ignore", windowsHide: true });
  const [ffmpegExitCode] = await once(ffmpeg, "exit");
  assert.equal(ffmpegExitCode, 0, "FFmpeg erstellt einen synthetischen lokalen Testton");

  session = new BroadcastSession({
    server: { host: "127.0.0.1", port, mountpoint, username: "source", presenterName: "Prüf-DJ", tls: false, isPublic: false },
    password: sourcePassword,
    app: { isPackaged: false },
    attachAudio: ({ port: audioPort }) => sendAudio("broadcast-attach", { host: "127.0.0.1", port: audioPort }),
    detachAudio: () => sendAudio("broadcast-detach"),
    onStatus: (status) => statuses.push(status),
  });
    await startIcecast(executable, serverRoot, configPath);
    await waitUntil(async () => {
      if (icecastProcess?.startError) throw icecastProcess.startError;
      if (icecastProcess?.exitCode !== null) throw new Error("Icecast wurde beim Start beendet.");
      try { await fetchStatus(port); return true; } catch { return false; }
    }, 8000, "Der lokale Icecast-Server wurde nicht bereit.");

    await startAudioEngine();
    await session.start();
    await waitUntil(() => engineStatus?.broadcast?.attached, 3000, "Der Audiomischer wurde nicht an den Sendeweg angeschlossen.");
    await waitUntil(async () => findMount(await fetchStatus(port), port), 6000, "Icecast hat den NAudio-Sendemix nicht veröffentlicht.");
    assert.equal(findMount(await fetchStatus(port),port).server_description,"Live mit Prüf-DJ","die freigegebene DJ-Kennung ist unabhängig vom privaten Streambenutzer und Musiktitel abrufbar");

    await sendAudio("load", { deck: "A", path: trackPath, normalizationGain: .1 });
    await sendAudio("volume", { deck: "A", value: 0, streamValue: 1 });
    await sendAudio("play", { deck: "A" });
    await waitUntil(() => engineStatus?.decks?.some((deck) => deck.deck === "A" && deck.playing), 3000, "NAudio hat den Testtitel nicht gestartet.");
    const startingPosition = engineStatus.decks.find((deck) => deck.deck === "A").position;
    await waitUntil(() => engineStatus?.decks?.some((deck) => deck.deck === "A" && deck.position > startingPosition + 0.25), 3000, "Die Wiedergabeposition des Testtitels lief nicht weiter.");

    const musicMetadata = formatBroadcastMetadata({title:'Grüße & Weiß 🎵',artist:'Björk + Gäste'});
    await session.updateMetadata(musicMetadata);
    await waitUntil(async () => getMountTitle(findMount(await fetchStatus(port), port)) === musicMetadata, 6000, "Icecast hat den Unicode-Musiktitel nicht korrekt übernommen.");
    const metadataListener = await connectListener(port,true);
    await waitUntil(() => metadataListener.titles.includes(musicMetadata),6000,'der tatsächliche Hörerstream enthält den Unicode-Titel nicht')
      .catch(error => { throw new Error(error.message+': '+JSON.stringify({interval:metadataListener.metadataInterval,titles:metadataListener.titles,bytes:metadataListener.bytes})); });
    metadataListener.response.destroy();
    const jingleMetadata = formatBroadcastMetadata({title:"Privater Jingle-Dateiname"},true,"source");
    await session.updateMetadata(jingleMetadata);
    await waitUntil(async () => getMountTitle(findMount(await fetchStatus(port), port)) === "source - Live bei Radio MischWerk", 6000, "Icecast hat die getrennte DJ-/Jingle-Anzeige nicht übernommen.");

    const firstListener = await connectListener(port);
    await waitUntil(() => firstListener.bytes >= 65536, 8000, "Der Icecast-Listener lieferte keine Daten aus dem NAudio-Sendemix.");
    assert.equal(firstListener.status, 200, "Der Icecast-Mount liefert HTTP 200");
    firstListener.response.destroy();
    const firstAudio = await measureListenerAudio(firstListener);
    assert.ok(firstAudio.rms > .04, "ein alter Normalisierungswert darf den tatsächlichen Hörerpegel nicht auf zehn Prozent absenken");
    const streamedBytesBeforeRestart = firstListener.bytes;
    const deckPositionBeforeRestart = engineStatus.decks.find((deck) => deck.deck === "A").position;

    await stopIcecast();
    await waitUntil(() => statuses.some((status) => status.status === "reconnecting"), 5000, "Mischwerk erkannte den Icecast-Ausfall nicht.");
    await delay(1200);
    await startIcecast(executable, serverRoot, configPath);
    await waitUntil(async () => {
      if (icecastProcess?.startError) throw icecastProcess.startError;
      if (icecastProcess?.exitCode !== null) throw new Error("Icecast wurde beim Neustart beendet.");
      try { await fetchStatus(port); return true; } catch { return false; }
    }, 8000, "Icecast konnte nach dem Ausfall nicht neu starten.");
    await waitUntil(async () => findMount(await fetchStatus(port), port), 15000, "Mischwerk hat den Audiostream nach dem Neustart nicht wieder verbunden.");
    await waitUntil(() => statuses.some((status) => status.status === "live" && status.text.includes("wiederhergestellt")), 4000, "Die Wiederverbindung wurde nicht als aktiv gemeldet.");
    const secondListener = await connectListener(port);
    await session.updateMetadata(musicMetadata);
    await waitUntil(async () => getMountTitle(findMount(await fetchStatus(port),port)) === musicMetadata,6000,'Metadaten fehlen nach Wiederverbindung');
    await waitUntil(() => secondListener.bytes >= 32768, 6000, "Der wiederverbundene NAudio-Sendemix lieferte keine Listenerdaten.");
    assert.equal(secondListener.status, 200, "Der wiederverbundene Icecast-Mount liefert HTTP 200");
    secondListener.response.destroy();
    const secondAudio = await measureListenerAudio(secondListener);

    console.log(JSON.stringify({
      serverVersion,
      bindAddress: `127.0.0.1:${port}`,
      sourceProtocol: "PUT HTTP/1.1",
      realAudioEngine: "NAudio/WASAPI",
      syntheticTrackPlayed: deckPositionBeforeRestart > 0.25,
      localMonitorMuted: true,
      audibleListenerAudioBeforeRestart: firstAudio,
      audibleListenerAudioAfterRestart: secondAudio,
      deckPositionBeforeRestartSeconds: Number(deckPositionBeforeRestart.toFixed(2)),
      musicMetadata,
      unicodeTitleInListenerStream: metadataListener.titles.includes(musicMetadata),
      metadataAfterReconnect: true,
      jingleMetadata,
      presenterDescription: "Live mit Prüf-DJ",
      listenerBytesBeforeRestart: streamedBytesBeforeRestart,
      listenerBytesAfterRestart: secondListener.bytes,
      reconnectAttempts: statuses.filter((status) => status.status === "reconnecting").length,
      recoveredToLive: true,
      microphone: "unused",
      externalServer: "unused",
    }, null, 2));
  } finally {
    for (const listener of listenerStates) listener.response?.destroy();
    await session?.stop({ notify: false });
    await stopIcecast();
    await stopAudioEngine();
    for (const { reject } of pending.values()) reject(new Error("Der Audiotest wurde beendet."));
    pending.clear();
    const resolvedWorkRoot = path.resolve(workRoot) + path.sep;
    const resolvedFixtureDirectory = path.resolve(fixtureDirectory);
    if (!resolvedFixtureDirectory.startsWith(resolvedWorkRoot))
      throw new Error("Testdateien liegen außerhalb von work und werden nicht entfernt.");
    fs.rmSync(resolvedFixtureDirectory, { recursive: true, force: true });
    if (configPath) await fs.promises.rm(configPath, { force: true });
  }
}

test("Die native Audioengine sendet mit echtem FFmpeg dauerhaft an den Loopback-Icecast", main);
