"use strict";
// Prüft den DOM-freien Sendeablauf-Controller mit Fake-API, Fake-Audio und Fake-Timern.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createBroadcastFlowController, messageOf } = require("../../../src/broadcast-flow-controller.js");

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve)); };
function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

function setup({ metadataResults = [], startBroadcast } = {}) {
  const log = [];
  const timers = [];
  const phases = [];
  const jingles = new Map();
  const flowRef = {};
  const api = {
    async audioCommand(command) { log.push(`audio:${command.action}${"muted" in command ? `:${command.muted}` : ""}`); },
    async startBroadcast(options) {
      log.push(options?.handover ? "start:handover" : "start");
      return startBroadcast ? startBroadcast(flowRef.flow, options) : undefined;
    },
    async stopBroadcast(options) {
      log.push(options?.drain ? "stop:drain" : "stop");
      return { drained: true };
    },
    async updateBroadcastMetadata(title) {
      log.push(`metadata:${title}`);
      return metadataResults.length ? metadataResults.shift() : { updated: true };
    },
    async loadShowPreparation() { return { introTrackId: "intro", outroTrackId: "outro", topic: "", wishboxOpen: true }; },
    async saveShowPreparation(value) { return value; },
    async setBroadcastTopic() {},
    async getServerSettings() { return {}; },
  };
  const showAudio = {
    cancel() { log.push("show:cancel"); },
    async restoreMusic() { log.push("show:restore"); },
    async prepareJingle(id) { log.push(`prepare:${id}`); },
    playJingle(id) {
      log.push(`play:${id}`);
      const pending = deferred();
      jingles.set(id, pending);
      return pending.promise;
    },
  };
  const autoDjState = {
    onLiveAccepted() { log.push("autodj:accepted"); return "start"; },
    reconnect() { log.push("autodj:reconnect"); },
  };
  const flow = createBroadcastFlowController({
    api, showAudio, autoDjState,
    getJingles: async () => [{ id: "intro" }, { id: "outro" }],
    getCurrentMetadata: () => "Interpret - Titel",
    prepareLiveStartTrack: async () => { log.push("prepare-live-track"); },
    hasQueuedTracks: () => true,
    startAutoDj: async () => { log.push("autodj:start"); },
    pauseShowMusic: async () => { log.push("music:pause"); },
    finishShowMusic: async ({ waitForTrackEnd }) => { log.push(`music:finish:${waitForTrackEnd}`); },
    editPreparation: async () => { log.push("edit"); return true; },
    onPhaseChange: (held) => phases.push([flowRef.flow?.phase, held]),
    setTimer: (callback, delay) => { timers.push({ callback, delay }); return timers.length; },
    clearTimer: () => {},
  });
  flowRef.flow = flow;
  return { flow, log, timers, phases, jingles };
}

async function prepareShow(flow, selection = { introTrackId: "intro", outroTrackId: "outro", topic: "", wishboxOpen: true }) {
  await flow.refreshAvailability({ host: "localhost", mountpoint: "/live", username: "dj", hasPassword: true });
  flow.adoptSelection(selection);
  flow.markPrepared({ live: false, emptyQueue: false });
}

test("Vorbereitung ist Pflicht vor dem Sendestart", async () => {
  const { flow, log } = setup();
  await flow.refreshAvailability({ host: "localhost", mountpoint: "/live", username: "dj", hasPassword: true });
  assert.equal(flow.networkText, "Bereit zum Verbinden");
  await flow.primaryAction();
  assert.deepEqual(log, ["edit"]);
  assert.equal(flow.state, "offline");
});

test("Intro spielt vollständig vor der Musik", async () => {
  const { flow, log, phases, jingles } = setup();
  await prepareShow(flow);
  await flow.primaryAction();
  assert.equal(flow.state, "connecting");
  assert.equal(flow.phase, "preparing");
  assert.deepEqual(log.slice(0, 3), ["music:pause", "prepare:intro", "start"]);
  flow.handleBroadcastEvent({ status: "live", text: "Sendung läuft", presenterName: "DJ Test" });
  await settle();
  assert.equal(flow.phase, "intro");
  assert.equal(flow.presenterName, "DJ Test");
  assert.ok(!log.includes("autodj:start"), "Musik darf vor dem Introende nicht starten");
  jingles.get("intro").resolve();
  await settle();
  assert.equal(flow.phase, "music");
  assert.ok(log.indexOf("autodj:start") > log.indexOf("play:intro"));
  assert.deepEqual(phases.map(([phase]) => phase), ["preparing", "intro", "music"]);
  assert.deepEqual(phases.map(([, held]) => held), [true, true, false]);
});

test("Reguläres Ende spielt Outro und leert die Puffer", async () => {
  const { flow, log, phases, jingles } = setup();
  await prepareShow(flow, { introTrackId: null, outroTrackId: "outro", topic: "", wishboxOpen: true });
  await flow.primaryAction();
  flow.handleBroadcastEvent({ status: "live", text: "Sendung läuft" });
  await settle();
  assert.equal(flow.phase, "music");
  log.length = 0; phases.length = 0;
  const ending = flow.primaryAction();
  await settle();
  assert.equal(flow.phase, "outro");
  assert.ok(!log.includes("stop:drain"), "Vor dem Outroende wird nicht getrennt");
  jingles.get("outro").resolve();
  await ending;
  assert.deepEqual(log, ["prepare:outro", "music:finish:true", "play:outro", "stop:drain"]);
  assert.deepEqual(phases.map(([phase]) => phase), ["checking-outro", "ending", "outro", "draining", "idle"]);
  assert.equal(flow.state, "offline");
  assert.equal(flow.networkText, "Sendung beendet");
  assert.equal(flow.prepared, false);
});

test("Ohne Outro wird unmittelbar ohne Drain getrennt", async () => {
  const { flow, log } = setup();
  await prepareShow(flow, { introTrackId: null, outroTrackId: null, topic: "", wishboxOpen: true });
  await flow.primaryAction();
  flow.handleBroadcastEvent({ status: "live", text: "Sendung läuft" });
  await settle();
  log.length = 0;
  await flow.primaryAction();
  assert.deepEqual(log, ["show:cancel", "audio:jingle-stop", "stop", "show:restore"]);
  assert.equal(flow.state, "offline");
});

test("Sofort beenden während des Intros verhindert verspätete Neustarts", async () => {
  const { flow, log, jingles } = setup();
  await prepareShow(flow);
  await flow.primaryAction();
  flow.handleBroadcastEvent({ status: "live", text: "Sendung läuft" });
  await settle();
  assert.equal(flow.phase, "intro");
  assert.equal(flow.managed, true);
  await flow.primaryAction();
  assert.equal(flow.phase, "idle");
  assert.ok(log.includes("stop") && !log.includes("stop:drain"));
  jingles.get("intro").resolve();
  await settle();
  assert.ok(!log.includes("autodj:start"), "Verspätetes Introende darf die Musik nicht starten");
  assert.equal(flow.phase, "idle");
});

test("Unerwartetes Offline beendet den Ablauf und verwirft die Vorbereitung", async () => {
  const { flow, log } = setup();
  await prepareShow(flow);
  await flow.primaryAction();
  flow.handleBroadcastEvent({ status: "offline", text: "Verbindung verloren" });
  assert.equal(flow.phase, "idle");
  assert.equal(flow.prepared, false);
  assert.ok(log.includes("audio:jingle-stop"));
});

test("Eingehende Übergabe: stumm verbinden, warten, erst dann entstummen und Intro", async () => {
  const { flow, log, jingles } = setup({
    startBroadcast(flow, options) {
      if (!options?.handover) return undefined;
      flow.handleBroadcastEvent({ status: "live", text: "Stumm verbunden" });
      return { status: "live" };
    },
  });
  await flow.refreshAvailability({ host: "localhost", mountpoint: "/live", username: "dj", hasPassword: true });
  await flow.prepareIncomingHandover();
  assert.equal(flow.handoverMode, "incoming-wait");
  assert.equal(flow.networkText, "Bereite stumme Übernahme vor …");
  await flow.connectIncomingHandover();
  assert.equal(flow.state, "live");
  assert.equal(flow.phase, "handover-wait");
  assert.ok(!log.includes("play:intro"), "Intro erst nach bestätigter Übergabe");
  const intro = flow.startIncomingHandoverIntro();
  await settle();
  assert.ok(log.indexOf("audio:broadcast-mute:false") < log.indexOf("play:intro"));
  jingles.get("intro").resolve();
  await intro;
  assert.equal(flow.phase, "music");
  assert.equal(flow.handoverMode, "");
  assert.equal(flow.networkText, "Sendung läuft · Übergabe abgeschlossen");
  assert.ok(log.includes("autodj:start"));
});

test("Abgebrochene eingehende Übergabe trennt und setzt zurück", async () => {
  const { flow, log } = setup();
  await flow.prepareIncomingHandover();
  await flow.abortIncomingHandover();
  assert.equal(flow.handoverMode, "");
  assert.equal(flow.prepared, false);
  assert.equal(flow.phase, "idle");
  await assert.rejects(flow.connectIncomingHandover(), /nicht vorbereitet/);
  assert.ok(!log.includes("start:handover"));
});

test("Ausgehende Übergabe beendet mit Outro ohne auf das Titelende zu warten", async () => {
  const { flow, log, jingles } = setup();
  await prepareShow(flow, { introTrackId: null, outroTrackId: "outro", topic: "", wishboxOpen: true });
  await flow.primaryAction();
  flow.handleBroadcastEvent({ status: "live", text: "Sendung läuft" });
  await settle();
  const finishing = flow.finishOutgoingHandover();
  await settle();
  assert.equal(flow.handoverMode, "outgoing");
  jingles.get("outro").resolve();
  assert.deepEqual(await finishing, { status: "offline" });
  assert.ok(log.includes("music:finish:false") && log.includes("stop:drain"));
  assert.equal(flow.handoverMode, "");
});

test("Unbestätigte Titelanzeige wird nach 15 Sekunden erneut gesendet", async () => {
  const { flow, log, timers } = setup({ metadataResults: [{ updated: false }, { updated: true }] });
  flow.handleBroadcastEvent({ status: "live", text: "Sendung läuft" });
  await settle();
  assert.equal(flow.metadataWarning, "Titelanzeige nicht aktualisiert; erneuter Versuch folgt");
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, 15000);
  timers[0].callback();
  await settle();
  assert.equal(flow.metadataWarning, "");
  assert.deepEqual(log.filter((entry) => entry.startsWith("metadata:")), ["metadata:Interpret - Titel", "metadata:Interpret - Titel"]);
});

test("Statuswechsel verwirft laufende Titelanzeigen-Wiederholungen", async () => {
  const { flow, log, timers } = setup({ metadataResults: [{ updated: false }] });
  flow.handleBroadcastEvent({ status: "live", text: "Sendung läuft" });
  await settle();
  flow.handleBroadcastEvent({ status: "reconnecting", text: "Verbindet neu" });
  assert.equal(flow.metadataWarning, "");
  timers[0].callback();
  await settle();
  assert.equal(log.filter((entry) => entry.startsWith("metadata:")).length, 1);
});

test("Verfügbarkeit verlangt vollständigen Moderatorenzugang", async () => {
  const { flow } = setup();
  await flow.refreshAvailability({ profiles: [{ id: "default", isBuiltIn: true, host: "h", mountpoint: "/x", username: "u", hasPassword: true }], activeServerId: "default" });
  assert.equal(flow.available, false);
  assert.equal(flow.publicTarget, true);
  assert.equal(flow.networkText, "Moderatorenzugang in den Einstellungen eintragen");
});

test("IPC-Präfixe werden aus Fehlermeldungen entfernt", () => {
  assert.equal(messageOf(new Error("Error invoking remote method 'x': Error: Kein Zugang")), "Kein Zugang");
  assert.equal(messageOf({}), "Der Sendeablauf konnte nicht abgeschlossen werden.");
});
