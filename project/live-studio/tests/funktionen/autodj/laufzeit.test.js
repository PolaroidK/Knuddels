"use strict";
// Verlangt das Benötigte selbst (siehe tests/hilfen/voraussetzungen.cjs).
require("node:test").before(() => { const v = require("../../hilfen/voraussetzungen.cjs"); v.audioEngine(); });
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const net = require("node:net");
const { decideAutoDjStep } = require("../../../src/auto-dj-scheduler");

if (process.platform !== "win32") throw new Error("Der Auto-DJ-Laufzeittest benötigt Windows und WASAPI.");

const root = path.resolve(__dirname, "../../..");
const workRoot = path.join(root, "../../build/live-studio", "test-work");
fs.mkdirSync(workRoot, { recursive: true });
const fixtureDirectory = fs.mkdtempSync(path.join(workRoot, "autodj-runtime-"));
const audioEnginePath = path.join(root, "../../build/live-studio", "audio-engine", "Mischwerk.AudioEngine.exe");
const ffmpegPath = path.join(root, "../../build/live-studio", "ffmpeg-runtime", "ffmpeg.exe");
const fixtureTrackPath = path.join(fixtureDirectory, "Testton.mp3");
const silentTrackPath = path.join(fixtureDirectory, "Stiller Testtitel.mp3");
const crossfadeSeconds = process.argv.includes("--without-crossfade") ? 0 : 0.5;
const completedFades = new Map();
const trackCount = 20;
const queue = Array.from({ length: trackCount }, (_, index) => "runtime-" + String(index + 1).padStart(2, "0"));
const playOrder = [];
const preparedTracks = { A: null, B: null };
let requestNumber = 0;
let status = null;
let engine;
let failed = null;
let streamGainSamples = [];
let firstPlayAt = 0;
let captureServer;
let captureSocket;
let firstPcmDiagnostic = null;
const pending = new Map();

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function send(action, values = {}) {
  const id = "runtime-command-" + (++requestNumber);
  const response = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  engine.stdin.write(JSON.stringify({ id, action, ...values }) + "\n");
  return response;
}

async function waitForReady() {
  const deadline = Date.now() + 15_000;
  while (!status?.ready && Date.now() < deadline) {
    if (failed) throw failed;
    await sleep(50);
  }
  if (!status?.ready) throw new Error("Der Audioprozess wurde nicht bereit.");
}

async function waitForStatus() {
  const deadline = Date.now() + 5_000;
  while ((!status?.decks || status.decks.length !== 2) && Date.now() < deadline) {
    if (failed) throw failed;
    await sleep(50);
  }
  if (!status?.decks || status.decks.length !== 2) throw new Error("Der Audioprozess meldet keine zwei Decks.");
}

function deckSnapshot(name) {
  const deck = status?.decks?.find((entry) => entry.deck === name);
  if (!deck) throw new Error("Status für Deck " + name + " fehlt.");
  return { ...deck, trackId: preparedTracks[name] };
}

async function prepare(deckName, trackId) {
  const result = await send("load", { deck: deckName, path: trackId === "runtime-01" ? fixtureTrackPath : silentTrackPath });
  if (trackId === "runtime-01") assert.ok(Math.abs(result.duration - 8) < .1, `der Messton dauert ${result.duration} statt acht Sekunden`);
  preparedTracks[deckName] = trackId;
  playOrder.push(trackId);
}

async function crossfade(step) {
  queue.shift();
  const fadeId = "runtime-" + completedFades.size;
  const durationMs = Math.max(10, crossfadeSeconds * 1000);
  const started = await send("crossfade", { outgoing: step.outgoing, incoming: step.incoming, durationMs, cueIn: 0, fadeId });
  const deadline = Date.now() + durationMs + 3000;
  while (!completedFades.has(fadeId) && Date.now() < deadline) { if (failed) throw failed; await sleep(20); }
  assert.ok(completedFades.has(fadeId), "der Audioprozess meldet das Ende der Überblendung");
  assert.ok(started.durationMs <= durationMs && Math.abs(completedFades.get(fadeId).durationMs - started.durationMs) < .03,
    "die Dauer ist auf die Restzeit begrenzt und stimmt bis auf höchstens ein Audiosample");
  await send("unload", { deck: step.outgoing });
  preparedTracks[step.outgoing] = null;
}

async function main() {
  for (const file of [audioEnginePath, ffmpegPath])
    if (!fs.existsSync(file)) throw new Error("Testlaufzeit fehlt: " + path.relative(root, file));

  const ffmpeg = spawn(ffmpegPath, [
    "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=8:sample_rate=44100",
    "-ac", "2", "-codec:a", "libmp3lame", "-q:a", "8", "-y", fixtureTrackPath,
  ], { stdio: "ignore", windowsHide: true });
  const [ffmpegExitCode] = await once(ffmpeg, "exit");
  assert.equal(ffmpegExitCode, 0, "FFmpeg erstellt den synthetischen Messton");
  const silentFfmpeg = spawn(ffmpegPath, [
    "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
    "-t", "2", "-codec:a", "libmp3lame", "-q:a", "8", "-y", silentTrackPath,
  ], { stdio: "ignore", windowsHide: true });
  const [silentExitCode] = await once(silentFfmpeg, "exit");
  assert.equal(silentExitCode, 0, "FFmpeg erstellt stille Folgetitel für den Laufzeittest");

  engine = spawn(audioEnginePath, [], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  const lines = readline.createInterface({ input: engine.stdout });
  lines.on("line", (line) => {
    try {
      const message = JSON.parse(line);
      if (message.type === "ready") status = { ...status, ready: true };
      if (message.type === "status") {
        status = message;
        const firstDeck = message.decks?.find((deck) => deck.playing);
        if (firstPlayAt && firstDeck && Number.isFinite(firstDeck.streamStartGainDb))
          streamGainSamples.push({ elapsedMs: Date.now() - firstPlayAt, gainDb: firstDeck.streamStartGainDb });
      }
      if (message.type === "crossfade-ended") completedFades.set(message.fadeId, message);
      if (message.type === "diagnostic" && message.stage === "first-nonsilent-pcm") firstPcmDiagnostic = message;
      if (message.type === "result" && pending.has(message.id)) {
        pending.get(message.id).resolve(message.result);
        pending.delete(message.id);
      }
      if (message.type === "error" && pending.has(message.id)) {
        pending.get(message.id).reject(new Error(message.message));
        pending.delete(message.id);
      }
    } catch (error) {
      failed = error;
    }
  });
  engine.stderr.on("data", (chunk) => {
    if (chunk.length) failed = new Error("Der Audioprozess meldete einen Fehler.");
  });
  engine.on("error", (error) => { failed = error; });
  engine.on("exit", (code) => {
    if (code !== 0) failed = new Error("Der Audioprozess wurde mit Exitcode " + code + " beendet.");
  });

  try {
    await waitForReady();
    await waitForStatus();
    captureServer = net.createServer((socket) => {
      captureSocket = socket;
      socket.on("data", () => {});
    });
    captureServer.listen(0, "127.0.0.1");
    await once(captureServer, "listening");
    await send("broadcast-attach", { host: "127.0.0.1", port: captureServer.address().port });
    assert.ok(captureSocket && !captureSocket.destroyed, "der native PCM-Sendezweig ist mit der lokalen Messaufnahme verbunden");
    await prepare("A", queue.shift());
    firstPlayAt = Date.now();
    await send("play", { deck: "A", streamFade: true });
    const diagnosticDeadline = Date.now() + 1000;
    while (!firstPcmDiagnostic && Date.now() < diagnosticDeadline) await sleep(20);
    assert.ok(firstPcmDiagnostic?.timestampUtc, "der erste hörbare PCM-Block erhält einen Zeitstempel ohne Zugangsdaten");
    let playbackStartedAt = Date.now();
    let activeDeckName = "A";
    await prepare("B", queue[0]);

    const deadline = Date.now() + 150_000;
    let transitions = 0;
    while (Date.now() < deadline) {
      if (failed) throw failed;
      const activeDeck = deckSnapshot(activeDeckName);
      if (Date.now() - playbackStartedAt > 3_500 && activeDeck.position < 0.1)
        throw new Error("Die Audioposition läuft nicht weiter: " + JSON.stringify(status.decks));
      const step = decideAutoDjStep({
        active: true,
        fading: false,
        queue,
        activeDeckName,
        decks: { A: deckSnapshot("A"), B: deckSnapshot("B") },
        crossfadeSeconds,
        ended: !activeDeck.playing && activeDeck.duration > 0 && activeDeck.position >= activeDeck.duration - .001,
        trackExists: queue.length > 0,
      });

      if (step.action === "wait") break;
      if (step.action === "prepare") {
        if (preparedTracks[step.deck] !== step.trackId) await prepare(step.deck, step.trackId);
        else await sleep(50);
        continue;
      }
      if (step.action === "transition") {
        assert.equal(step.trackId, queue[0], "der nächste Warteschlangentitel wird geladen");
        await crossfade(step);
        activeDeckName = step.incoming;
        playbackStartedAt = Date.now();
        transitions += 1;
        if (queue.length) await prepare(step.outgoing, queue[0]);
        continue;
      }
      await sleep(50);
    }

    assert.equal(queue.length, 0, "alle Titel wurden aus der Warteschlange übernommen");
    assert.equal(transitions, trackCount - 1, `${trackCount} Titel liefen über echte Deckübergänge`);
    const ramp = streamGainSamples.filter((sample) => sample.elapsedMs <= 2100);
    assert.ok(ramp.length >= 8, "der native Stream-Pegel liefert ausreichend Statusmesspunkte");
    assert.ok(ramp.every(sample => Math.abs(sample.gainDb) < .01), "der Live-Start beginnt sofort bei 100 % ohne feste Absenkung");
    const reachedTarget = streamGainSamples.filter((sample) => sample.elapsedMs >= 2100);
    assert.ok(reachedTarget.length >= 5, "der Zielpegel bleibt nach der Einblendung bis zum Ende des Titellaufs konstant messbar");
    assert.ok(reachedTarget.every((sample) => Math.abs(sample.gainDb) <= .5), "die Einblendung erreicht den Zielpegel innerhalb ±0,5 dB");
    const plateauSpreadDb = Math.max(...reachedTarget.map((sample) => sample.gainDb)) - Math.min(...reachedTarget.map((sample) => sample.gainDb));
    assert.ok(plateauSpreadDb <= .1,
      "der Stream-Pegel bleibt bis zum Titelwechsel konstant");
    const targetGainDb = reachedTarget.reduce((sum, sample) => sum + sample.gainDb, 0) / reachedTarget.length;
    assert.deepEqual(playOrder, Array.from({ length: trackCount }, (_, index) => "runtime-" + String(index + 1).padStart(2, "0")));
    const finished = decideAutoDjStep({
      active: true,
      fading: false,
      queue,
      activeDeckName,
      decks: { A: deckSnapshot("A"), B: deckSnapshot("B") },
      crossfadeSeconds,
      ended: true,
      trackExists: false,
    });
    assert.deepEqual(finished, { action: "wait" }, "nach dem letzten Titel wartet Auto-DJ auf weitere Titel");

    console.log(JSON.stringify({
      audioEnginePlayback: "passed",
      syntheticToneDurationSeconds: 8,
      silentFollowUpDurationSeconds: 2,
      streamLevelMeasurement: { startDb: Number(ramp[0].gainDb.toFixed(2)), targetDb: Number(targetGainDb.toFixed(2)),
        originalLevelFromStart: true, plateauSpreadDb: Number(plateauSpreadDb.toFixed(2)) },
      tracksPlayed: playOrder.length,
      realDeckCrossfades: transitions,
      crossfadeSeconds,
      waitsAfterQueueEnd: true,
      nativeEqualPowerFades: completedFades.size,
      queueOrderPreserved: true,
      broadcastAndMicrophone: "unused",
    }, null, 2));
  } finally {
    if (engine && !engine.killed) {
      try { await send("broadcast-detach"); } catch {}
      try { engine.stdin.end(); } catch {}
      await Promise.race([once(engine, "exit"), sleep(5_000)]);
      if (engine.exitCode === null) engine.kill();
    }
    captureSocket?.destroy();
    if (captureServer?.listening) await new Promise((resolve) => captureServer.close(resolve));
    const resolvedWorkRoot = path.resolve(workRoot) + path.sep;
    const resolvedFixtureDirectory = path.resolve(fixtureDirectory);
    if (!resolvedFixtureDirectory.startsWith(resolvedWorkRoot))
      throw new Error("Testdateien liegen außerhalb von work und werden nicht entfernt.");
    fs.rmSync(resolvedFixtureDirectory, { recursive: true, force: true });
  }
}

test("Der Auto-DJ blendet mit der echten Audioengine über", main);
