"use strict";
// Voraussetzungen der Fachtests: Jeder Test verlangt, was er braucht, selbst und bereitet es bei Bedarf über die
// Bereichswerkzeuge unter tools/ vor (geprüftes FFmpeg, veröffentlichte Audioengine, Firebase-CLI und Icecast-Testwerkzeug).
// Alles liegt unter build/live-studio/; persönliche Profile und Musik bleiben unberührt.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const area = path.resolve(__dirname, "../..");
const build = path.resolve(area, "../../build/live-studio");

function run(command, args, label, options = {}) {
  const result = spawnSync(command, args, { cwd: area, stdio: "inherit", windowsHide: true, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${label} ist fehlgeschlagen (Exitcode ${result.status}).`);
}
const script = (name, label) => run("pwsh", ["-NoProfile", "-File", path.join(area, "tools", name)], label);

// Neueste Änderungszeit aller Quelldateien eines Ordners.
function newest(directory) {
  let latest = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { if (!["bin", "obj"].includes(entry.name)) latest = Math.max(latest, newest(file)); }
    else latest = Math.max(latest, fs.statSync(file).mtimeMs);
  }
  return latest;
}

/** Pfad des geprüften FFmpeg unter build/live-studio/ffmpeg-runtime; fehlt es, bereitet npm run ffmpeg:prepare es vor. */
function ffmpeg() {
  const file = path.join(build, "ffmpeg-runtime", "ffmpeg.exe");
  if (!fs.existsSync(file)) script("Install-Ffmpeg.ps1", "Die FFmpeg-Vorbereitung");
  return file;
}

/** Veröffentlichte Audioengine; sie wird neu veröffentlicht, wenn eine Quelle der Engine jünger ist. */
function audioEngine() {
  ffmpeg();
  const file = path.join(build, "audio-engine", "Mischwerk.AudioEngine.exe");
  if (!fs.existsSync(file) || fs.statSync(file).mtimeMs < newest(path.join(area, "audio-engine"))) {
    script("Publish-AudioEngine.ps1", "Die Veröffentlichung der Audioengine");
  }
  return file;
}

/** Firebase-CLI und Icecast-Testwerkzeug unter build/live-studio/test-tools; setzt FIREBASE_TEST_CLI. */
function testTools() {
  const cli = path.join(build, "test-tools", "firebase-cli", "node_modules", ".bin", "firebase.cmd");
  const icecast = path.join(build, "test-tools", "icecast-test", "server", "bin", "icecast.exe");
  if (!fs.existsSync(cli) || !fs.existsSync(icecast)) script("Install-TestTools.ps1", "Die Vorbereitung der Testwerkzeuge");
  process.env.FIREBASE_TEST_CLI = cli;
  return { cli, icecast };
}

/** Startet einen Prüfhelfer in einem eigenen Prozess (Electron-Helfer starten sich selbst unter Electron neu). */
function node(helper, args = [], label = path.basename(helper)) {
  run(process.execPath, [path.join(__dirname, helper), ...args], label);
}

module.exports = { area, build, run, ffmpeg, audioEngine, testTools, node };
