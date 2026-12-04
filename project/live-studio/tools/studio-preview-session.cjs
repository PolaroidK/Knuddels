"use strict";
// Gemeinsamer Unterbau von Studio-Simulation und Funktionsvorschau: isoliertes Electron-Profil,
// Studiofenster mit synthetischer IPC, Testadapter und Hilfen für Auswertung und Aufnahmen.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { installPreviewIpc } = require("./studio-preview-ipc.cjs");
const { installQaAdapter } = require("./studio-qa-adapter.cjs");

const root = path.resolve(__dirname, "..");
// Testarbeitsdateien liegen im Repository-Stamm unter build/live-studio/test-work.
const work = path.resolve(root, "../../build/live-studio/test-work");
// Gemeinsame Ramp-Testvektoren liegen im Repository-Stamm unter project/contracts/.
const rampExamplesPath = path.resolve(__dirname, "../../contracts/ramp-v1.examples.json");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Startet das Einstiegsskript unter Electron neu, falls es mit Node aufgerufen wurde.
// Liefert true, wenn der Aufrufer bereits in Electron läuft.
function ensureElectron(entryFile, { visible = false } = {}) {
  if (process.versions.electron) return true;
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const result = require("node:child_process").spawnSync(require("electron"), [entryFile, ...process.argv.slice(2)], {
    cwd: root, env, windowsHide: !visible, stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

// Muss vor app.whenReady laufen: eigenes, frisches userData-Verzeichnis je Lauf.
function prepareIsolatedApp() {
  const { app } = require("electron");
  app.disableHardwareAcceleration();
  require("node:fs").mkdirSync(work, { recursive: true });
  app.setPath("userData", require("node:fs").mkdtempSync(path.join(work, "studio-runtime-")));
  return app;
}

// Öffnet das Studiofenster. interactive schaltet Offscreen ab und lässt die Liveinfo echte Quellen abrufen;
// holdStartup hält Anmeldung und Profil für die Prüfung der Startsperre zurück.
async function openStudio({ interactive = false, holdStartup = true } = {}) {
  const { app, BrowserWindow, ipcMain } = require("electron");
  await app.whenReady();
  let win;
  const liveInfoWindows = require("../src/main-live-info").createLiveInfoWindows({ ipcMain, getOwner: () => win, service: interactive ? undefined : { load: async () => require("../tests/hilfen/studio/studio-live-info.cjs").fixture } });
  win = new BrowserWindow({ width: 1758, height: 920, show: false,
    webPreferences: { preload: path.join(__dirname, "studio-preview-preload.cjs"), sandbox: true, contextIsolation: true, offscreen: !interactive, backgroundThrottling: false } });
  win.on("closed", () => liveInfoWindows.close());
  win.webContents.on("console-message", (event) => {
    if (event.level === "error" || event.level === "warning")
      console.error("Studiotest-Oberfläche:", event.message);
  });
  win.webContents.session.webRequest.onBeforeRequest((details, done) => {
    done({ cancel: !details.url.startsWith("file:") || details.url.endsWith("/renderer.js") });
  });
  await win.loadFile(path.join(root, "src", "index.html"));
  const renderer = await fs.readFile(path.join(root, "src", "renderer.js"), "utf8");
  const rampPreviewFixture = require(rampExamplesPath)[0].payload;
  // Die synthetische IPC läuft vor renderer.js, der Testadapter danach im selben Gültigkeitsbereich.
  const bootstrapResult = await win.webContents.executeJavaScript(`(() => { try {
    (${installPreviewIpc})(${JSON.stringify({ holdStartup })});
    ${renderer}
    ;(${installQaAdapter})(studio, ${JSON.stringify(rampPreviewFixture)});
  } catch (error) { return { bootstrapError: error.stack || String(error) }; } })()`);
  if (bootstrapResult?.bootstrapError) throw new Error(bootstrapResult.bootstrapError);

  async function captureStudioPage(rectangle) {
    // Der Offscreen-Compositor kann direkt nach Größenwechseln kurz kein Bild liefern.
    // Nur diesen Aufnahmefehler begrenzt wiederholen; Prüfungen bleiben unverändert.
    for (let attempt = 0; ; attempt++) {
      try {
        const image = await win.webContents.capturePage(rectangle);
        assert.equal(image.isEmpty(), false, 'die Studioaufnahme darf nicht leer sein');
        return image;
      } catch (error) {
        if (!/UnknownVizError/.test(error.message) || attempt >= 3) throw error;
        console.warn(`Studioaufnahme wartet auf den Compositor (${attempt + 1}/3).`);
        win.webContents.invalidate();
        await delay(150 * (attempt + 1));
      }
    }
  }
  const evaluate = (code) => win.webContents.executeJavaScript(code);
  const snapshot = () => evaluate("qa.snapshot()");
  const waitFor = async (predicate, label, timeoutMs = 6000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const state = await snapshot();
      assert.deepEqual(state.errors, [], "keine Fehler in der Oberfläche");
      if (await predicate(state)) return state;
      await delay(20);
    }
    throw new Error(label + ": " + JSON.stringify(await snapshot()) + JSON.stringify(await evaluate("qa.showSnapshot()")));
  };
  const waitForShow = async (predicate, label) => {
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline) {
      assert.deepEqual((await snapshot()).errors, [], "keine Fehler in der Oberfläche");
      const state = await evaluate("qa.showSnapshot()");
      if (predicate(state)) return state;
      await delay(20);
    }
    throw new Error(label + ": " + JSON.stringify(await evaluate("qa.showSnapshot()")));
  };
  const waitUntilReady = async () => {
    const readyDeadline = Date.now() + 6000;
    while (!await evaluate("qa.ready()")) {
      if (Date.now() > readyDeadline) throw new Error("Der Studiotest wurde nicht bereit.");
      await delay(20);
    }
  };
  // capture bleibt der Name für die bestehenden studio-*-checks.cjs.
  return { win, liveInfoWindows, evaluate, snapshot, waitFor, waitForShow, waitUntilReady, delay, work,
    captureStudioPage, capture: captureStudioPage };
}

module.exports = { ensureElectron, prepareIsolatedApp, openStudio, delay, work, rampExamplesPath };
