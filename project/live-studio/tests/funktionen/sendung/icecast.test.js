"use strict";
// Verlangt das Benötigte selbst (siehe tests/hilfen/voraussetzungen.cjs).
require("node:test").before(() => { const v = require("../../hilfen/voraussetzungen.cjs"); v.ffmpeg(); v.testTools(); });
const test = require("node:test");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { BroadcastSession } = require("../../../src/broadcast");

const mountpoint = "/mischwerk-test.mp3";
const sourcePassword = "mischwerk-local-test-pass";
const adminPassword = "mischwerk-local-admin-pass";
const statuses = [];
let pcmSocket;
let pcmTimer;
let pcmFramesSubmitted = 0;
let icecastProcess;
let listenerRequest;
let listenerBytes = 0;
let listenerStatus;

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function getFreePort() {
  const server = net.createServer();
  server.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function makeLocalConfig(template, port) {
  const listenSocket = /<listen-socket>\s*<port>\d+<\/port>[\s\S]*?<\/listen-socket>/;
  if (!listenSocket.test(template)) throw new Error("Die Icecast-Konfiguration enthält keinen aktiven Listener.");

  let config = template.replace(listenSocket, (block) => {
    const portLine = block.match(/<port>\d+<\/port>/)?.[0];
    if (!portLine) throw new Error("Der aktive Icecast-Listener hat keinen Port.");
    let nextBlock = block.replace(portLine, `<port>${port}</port>`);
    nextBlock = nextBlock.replace(/<!--\s*<bind-address>[^<]*<\/bind-address>\s*-->/, "<bind-address>127.0.0.1</bind-address>");
    if (!nextBlock.includes("<bind-address>")) nextBlock = nextBlock.replace("</listen-socket>", "<bind-address>127.0.0.1</bind-address>\n</listen-socket>");
    return nextBlock;
  });

  config = config.replace(/<source-password>[\s\S]*?<\/source-password>/, `<source-password>${sourcePassword}</source-password>`);
  config = config.replace(/<admin-password>[\s\S]*?<\/admin-password>/, `<admin-password>${adminPassword}</admin-password>`);
  return { config, port };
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

async function waitUntil(predicate, timeoutMs, message) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await predicate()) return;
    await delay(50);
  }
  throw new Error(message);
}

async function startIcecast(executable, serverRoot, configPath) {
  const child = spawn(executable, ["-c", configPath], { cwd: serverRoot, stdio: "ignore", windowsHide: true });
  child.once("error", (error) => {
    child.startError = error;
  });
  icecastProcess = child;
  return child;
}

async function stopIcecast() {
  const child = icecastProcess;
  icecastProcess = null;
  if (!child || child.exitCode !== null) return;
  child.kill();
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    delay(3000),
  ]);
  if (child.exitCode === null) child.kill("SIGKILL");
}

function connectListener(port) {
  return new Promise((resolve, reject) => {
    listenerRequest = http.get(`http://127.0.0.1:${port}${mountpoint}`, (response) => {
      listenerStatus = response.statusCode;
      response.on("data", (chunk) => { listenerBytes += chunk.length; });
      response.on("error", () => {});
      resolve(response);
    });
    listenerRequest.once("error", reject);
  });
}

async function main() {
  const projectRoot = path.resolve(__dirname, "../../..");
  const bundledTestServer = path.join(projectRoot, "../../build/live-studio", "test-tools", "icecast-test", "server", "bin", "icecast.exe");
  const executableInput = process.env.ICECAST_TEST_EXE || bundledTestServer;
  if (!fs.existsSync(executableInput)) throw new Error("Die lokale Icecast-Testinstanz fehlt. Setze ICECAST_TEST_EXE auf Icecast.exe.");
  const executable = path.resolve(executableInput);
  if (!fs.existsSync(executable)) throw new Error("Die angegebene Icecast.exe wurde nicht gefunden.");
  const serverRoot = path.dirname(path.dirname(executable));
  const templatePath = path.join(serverRoot, "icecast.xml");
  if (!fs.existsSync(templatePath)) throw new Error("Neben Icecast.exe fehlt die Standarddatei icecast.xml.");

  const ffmpegPath = path.resolve(__dirname, "../../../../../build/live-studio/ffmpeg-runtime/ffmpeg.exe");
  if (!fs.existsSync(ffmpegPath)) throw new Error("Führe zuerst npm run ffmpeg:prepare aus.");

  const port = await getFreePort();
  const configPath = path.join(serverRoot, `icecast-mischwerk-test-${crypto.randomUUID()}.xml`);
  const { config } = makeLocalConfig(fs.readFileSync(templatePath, "utf8"), port);
  fs.writeFileSync(configPath, config, "utf8");

  const version = spawnSync(executable, ["-v"], { cwd: serverRoot, encoding: "utf8", windowsHide: true });
  const versionText = `${version.stdout || ""}\n${version.stderr || ""}`;
  const serverVersion = versionText.match(/Icecast\s+([0-9]+\.[0-9]+\.[0-9]+)/i)?.[1] || "unbekannt";

  const session = new BroadcastSession({
    server: { host: "127.0.0.1", port, mountpoint, username: "source", tls: false, isPublic: false },
    password: sourcePassword,
    app: { isPackaged: false },
    attachAudio: async ({ port: audioPort }) => {
      pcmSocket = net.connect(audioPort, "127.0.0.1");
      await new Promise((resolve, reject) => {
        pcmSocket.once("connect", resolve);
        pcmSocket.once("error", reject);
      });
      pcmTimer = setInterval(() => {
        if (!pcmSocket?.writable) return;
        pcmFramesSubmitted += 441;
        pcmSocket.write(Buffer.alloc(441 * 2 * 4));
      }, 10);
    },
    detachAudio: async () => {
      clearInterval(pcmTimer);
      pcmSocket?.destroy();
      pcmSocket = null;
    },
    onStatus: (status) => statuses.push(status),
  });

  let rejectedAudioAttached = false;
  let rejectedAudioDetached = false;
  const rejectedStatuses = [];
  const rejectedSession = new BroadcastSession({
    server: { host: "127.0.0.1", port, mountpoint, username: "source", tls: false, isPublic: false },
    password: "mischwerk-local-wrong-pass",
    app: { isPackaged: false },
    attachAudio: async () => { rejectedAudioAttached = true; },
    detachAudio: async () => { rejectedAudioDetached = true; },
    onStatus: status => { rejectedStatuses.push(status.status); },
  });

  try {
    await startIcecast(executable, serverRoot, configPath);
    await waitUntil(async () => {
      if (icecastProcess?.startError) throw icecastProcess.startError;
      if (icecastProcess?.exitCode !== null) throw new Error("Icecast wurde beim Start beendet.");
      try { await fetchStatus(port); return true; } catch { return false; }
    }, 8000, "Der lokale Icecast-Server wurde nicht bereit.");

    let rejectedCredentials = false;
    try {
      await rejectedSession.start();
    } catch (error) {
      rejectedCredentials = /HTTP 401/.test(error.message);
    } finally {
      await rejectedSession.stop({ notify: false });
    }
    // Der Audiozweig wird für einen schnellen Start schon vor dem Handshake vorbereitet.
    // Eine direkte 401-Ablehnung darf keinen erfolgreichen Start bestätigen und räumt auf.
    if (!rejectedCredentials || rejectedStatuses.includes("live") || !rejectedAudioDetached)
      throw new Error("Abgewiesene Zugangsdaten dürfen keinen Live-Status hinterlassen; Audio wird getrennt.");

    await session.start();
    await waitUntil(async () => findMount(await fetchStatus(port), port), 6000, "Icecast hat den ersten Source nicht veröffentlicht.");
    await session.updateMetadata("Testtitel Eins");
    await waitUntil(async () => getMountTitle(findMount(await fetchStatus(port), port)) === "Testtitel Eins", 6000, "Icecast hat den echten Musiktitel nicht übernommen.");
    await session.updateMetadata("Mischwerk Radio");
    await waitUntil(async () => getMountTitle(findMount(await fetchStatus(port), port)) === "Mischwerk Radio", 6000, "Icecast hat den Jingle-Überblendtitel nicht übernommen.");
    const listener = await connectListener(port);
    await waitUntil(() => listenerBytes >= 4096, 6000, "Der Icecast-Listener lieferte keine MP3-Audiodaten.");
    if (listenerStatus !== 200) throw new Error(`Der Icecast-Mount lieferte HTTP ${listenerStatus}.`);
    listener.destroy();

    await stopIcecast();
    await waitUntil(() => statuses.some((status) => status.status === "reconnecting"), 5000, "Mischwerk erkannte den Icecast-Ausfall nicht.");
    await delay(1200);
    await startIcecast(executable, serverRoot, configPath);
    await waitUntil(async () => {
      if (icecastProcess?.startError) throw icecastProcess.startError;
      if (icecastProcess?.exitCode !== null) throw new Error("Icecast wurde beim Neustart beendet.");
      try { await fetchStatus(port); return true; } catch { return false; }
    }, 8000, "Icecast konnte nach dem Ausfall nicht neu starten.");
    await waitUntil(async () => findMount(await fetchStatus(port), port), 15000, "Mischwerk hat den Source nach dem Neustart nicht wieder verbunden.");
    await waitUntil(
      () => statuses.some((status) => status.status === "live" && status.text.includes("wiederhergestellt")),
      4000,
      "Mischwerk meldete die echte Icecast-Wiederverbindung nicht als aktiv.",
    );

    console.log(JSON.stringify({
      serverVersion,
      bindAddress: `127.0.0.1:${port}`,
      sourceProtocol: "PUT HTTP/1.1",
      invalidCredentialsRejected: rejectedCredentials,
      prewarmedAudioDetached: rejectedAudioDetached,
      audioWasPrewarmed: rejectedAudioAttached,
      musicMetadata: "Testtitel Eins",
      jingleMetadata: "Mischwerk Radio",
      listenerHttpStatus: listenerStatus,
      listenerMp3Bytes: listenerBytes,
      reconnectAttempts: statuses.filter((status) => status.status === "reconnecting").length,
      recoveredToLive: true,
      pcmFramesSubmitted,
    }, null, 2));
  } finally {
    listenerRequest?.destroy();
    await session.stop({ notify: false });
    await stopIcecast();
    await fs.promises.rm(configPath, { force: true });
  }
}

test("Der Encoder überträgt an einen isolierten Icecast-Loopbackserver", main);
