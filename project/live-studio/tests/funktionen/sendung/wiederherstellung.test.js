"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { createBroadcastControl } = require("../../../src/broadcast-control");
const { BroadcastProgress } = require("../../../src/broadcast-progress");
const { BroadcastSession } = require("../../../src/broadcast");
const { registerBroadcastIpc } = require("../../../src/broadcast-ipc");

// Virtuelle Cloud und lokale Nutzdaten; keine echte Anmeldung oder Sendeverbindung.
function fixture() {
  let time = 100000, stored = {}, broadcast = null, audio = null, timerId = 0;
  const timers = new Map(), receipts = new Map(), requests = [], views = [];
  const network = { available: true, permitted: true, loseAcquire: false };
  const target = { host: "localhost", port: 8000, tls: false, mountpoint: "/dj01",
    moderatorId: "1", username: "synthetic", password: "synthetic" };
  const server = { ...target, id: "default", isBuiltIn: true, passwordEncrypted: "c3ludGhldGlj" };
  const copy = value => JSON.parse(JSON.stringify(value));
  const client = {
    getIdentity: () => ({ uid: "synthetic-dj" }),
    loadDjAccessBinding: async () => {
      if (!network.permitted) throw Object.assign(new Error("Freigabe entzogen"), { status: 403 });
      return { access: target, targetBindingRevision: "1:2" };
    },
    async studioBroadcastRequest(input) {
      requests.push({ operation: input.operation, requestId: input.requestId, at: time });
      if (!network.available) throw new Error("Isolierter Internetverlust");
      if (input.operation === "status") return { contractVersion: 2, serverTime: time,
        revision: broadcast?.revision || 0, supportsWishboxPreparation: true,
        broadcast: broadcast && { ...copy(broadcast), state: broadcast.validUntil <= time ? "expired" : broadcast.state },
        commands: (input.requestIds || []).filter(id => receipts.has(id))
          .map(requestId => ({ requestId, result: copy(receipts.get(requestId)) })) };
      if (receipts.has(input.requestId)) return copy(receipts.get(input.requestId));
      if (input.operation === "acquire") {
        assert.ok(!broadcast || broadcast.validUntil <= time);
        broadcast = { sessionId: randomUUID(), authorityEpoch: randomUUID(), revision: (broadcast?.revision || 0) + 1,
          state: "reserved", topic: "", validUntil: time + 45000, targetBindingRevision: "1:2" };
      } else {
        if (broadcast.validUntil <= time) throw Object.assign(new Error("Sendefreigabe abgelaufen"),
          { status: 409, providerCode: "session_expired" });
        assert.equal(input.sessionId, broadcast.sessionId);
        if (["confirmConnection", "heartbeat"].includes(input.operation)) {
          assert.ok(input.evidence.pcmFrames > (broadcast.pcmFrames || 0));
          assert.ok(input.evidence.sourceAudioBytes > (broadcast.sourceAudioBytes || 0));
          if (input.operation === "confirmConnection" && !broadcast.started) {
            broadcast.wishboxOpen = input.wishboxOpen !== false; broadcast.started = true;
          }
          Object.assign(broadcast, input.evidence, { state: "live", connectionGeneration: input.connectionGeneration,
            validUntil: time - input.evidence.progressAgeMs + 45000 });
        } else if (input.operation === "setTopic") { broadcast.topic = input.topic; broadcast.revision++; }
        else if (input.operation === "setWishbox") { broadcast.wishboxOpen = input.open; broadcast.revision++; }
        else if (input.operation === "suspend") { broadcast.state = "interrupted"; broadcast.revision++; }
        else assert.fail("Unerwartete Mutation: " + input.operation);
      }
      const result = { contractVersion: 2, serverTime: time, requestId: input.requestId, applied: true, broadcast: copy(broadcast) };
      receipts.set(input.requestId, result);
      if (input.operation === "acquire" && network.loseAcquire) {
        network.loseAcquire = false; throw new Error("Isoliert verlorene Reservierungsantwort");
      }
      return copy(result);
    },
  };
  const control = createBroadcastControl({ getClient: async () => client,
    getStore: () => ({ read: async () => stored, save: async patch => { stored = { ...stored, ...patch }; } }),
    getAudio: () => audio, now: () => time, onChange: value => views.push(value),
    schedule: (callback, delay) => { timers.set(++timerId, { callback, at: time + delay }); return timerId; },
    cancel: id => timers.delete(id) });
  function feed() {
    if (!audio?.progress?.connectionGeneration) return;
    audio.progress.pcm(352800);
    audio.progress.source(40000, audio.progress.connectionGeneration);
  }
  function localAudio(settings = server) {
    const progress = new BroadcastProgress({ now: () => time }); progress.begin();
    audio = { status: "live", muted: false, serverSettings: settings, password: target.password,
      progress, sampleConnectionEvidence: () => progress.sample() };
    feed();
  }
  async function elapse(duration) {
    const until = time + duration;
    for (;;) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > until) break;
      time = next[1].at; timers.delete(next[0]); feed(); await next[1].callback();
    }
    time = until; feed();
  }
  return { control, server, target, network, requests, views, elapse, feed, localAudio,
    foreignBroadcast() { broadcast = { sessionId: randomUUID(), authorityEpoch: randomUUID(), revision: 100,
      state: "live", topic: "Andere Sendung", validUntil: time + 45000, targetBindingRevision: "1:2" }; },
    get audio() { return audio; }, set audio(value) { audio = value; },
    get time() { return time; },
    async start() { localAudio(); await control.prepareStart({ server, password: target.password }); await control.tick(); },
  };
}

test("Kurzer Internetverlust wird mit frischem Fortschritt innerhalb der bestehenden Freigabe aufgeholt", async t => {
  const f = fixture(); t.after(() => f.control.reset()); await f.start();
  f.network.available = false; await f.elapse(20000);
  f.network.available = true; await f.elapse(10000);
  assert.equal(f.control.view().confirmed, true);
  assert.equal(f.requests.filter(x => x.operation === "acquire").length, 1);
  await f.elapse(120000);
  assert.equal(f.control.view().confirmed, true, "Verlängerungen über mehrere Freigabefristen");
});

test("Nach längerem Internetverlust werden Audio-Rückkehr und öffentliche Freigabe automatisch bestätigt", async t => {
  const f = fixture(); t.after(() => f.control.reset()); await f.start();
  f.audio.status = "reconnecting"; f.network.available = false;
  f.control.connectionChanged({ status: "reconnecting" }); await new Promise(resolve => setImmediate(resolve));
  await f.elapse(60000); f.network.available = true; await f.elapse(10000);
  assert.equal(f.views.at(-1).canReserveAgain, false);
  const runningAudio = f.audio;
  f.audio.status = "live"; f.control.connectionChanged({ status: "live" });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.views.at(-1).confirmed, true, "Kein menschlicher Bestätigungsschritt");
  assert.equal(f.requests.filter(x => x.operation === "acquire").length, 2);
  assert.equal(f.audio, runningAudio);
  await f.elapse(120000); assert.equal(f.control.view().confirmed, true);
});

test("Echter Startadapter erhält Profilkennung und erneuert die Freigabe ohne zweiten Audiostart", async t => {
  const f = fixture(); const handlers = new Map(); let starts = 0;
  const originalStart = BroadcastSession.prototype.start;
  t.after(() => { BroadcastSession.prototype.start = originalStart; f.control.reset(); });
  BroadcastSession.prototype.start = async function () {
    starts++; this.status = "live";
    this.progress = new BroadcastProgress({ now: () => f.time }); this.progress.begin();
    this.sampleConnectionEvidence = () => this.progress.sample(); f.feed();
    return { status: "live" };
  };
  registerBroadcastIpc({ ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    BrowserWindow: { getAllWindows: () => [] }, app: {}, diagnostics: {}, broadcastControl: f.control,
    getSession: () => f.audio, setSession: value => { f.audio = value; }, authorizeBroadcast: async () => {},
    safeStorage: { isAsyncEncryptionAvailable: async () => true, decryptStringAsync: async () => "synthetic" },
    readStoredSettings: async () => ({ showPreparation: { topic: "Prüfsendung" } }),
    ensureServerProfiles: async () => ({ profiles: [f.server], activeServerId: "default" }),
    validateServerProfile: value => ({ host: value.host, port: value.port, mountpoint: value.mountpoint,
      username: value.username, tls: value.tls }),
    startAudioEngine: async () => {}, sendAudioCommand: async () => {}, audioEngineAvailable: () => false });
  await handlers.get("broadcast:start")({}, {});
  assert.equal(f.control.view().confirmed, true);
  assert.equal(f.audio.serverSettings.id, "default");
  const runningAudio = f.audio;
  f.network.available = false; await f.elapse(60000);
  f.network.available = true; await f.elapse(10000);
  assert.equal(f.control.view().confirmed, true, "Automatische Freigabe nach Rückkehr der Cloud");
  assert.equal(f.requests.filter(x => x.operation === "acquire").length, 2);
  assert.equal(f.audio, runningAudio); assert.equal(starts, 1);
  await f.elapse(120000); assert.equal(f.control.view().confirmed, true);
});

test("Automatische Wiederherstellung verlangt frische Nutzdaten und übernimmt keine andere DJ-Sendung", async t => {
  for (const blocked of ["stale", "foreign", "permission"]) {
    const f = fixture(); t.after(() => f.control.reset()); await f.start();
    f.network.available = false; await f.elapse(60000);
    if (blocked === "stale") f.audio.sampleConnectionEvidence = () => null;
    if (blocked === "foreign") f.foreignBroadcast();
    if (blocked === "permission") f.network.permitted = false;
    f.network.available = true; await f.elapse(10000);
    assert.equal(f.control.view().confirmed, false, blocked);
    assert.equal(f.requests.filter(x => x.operation === "acquire").length, 1, blocked);
  }
});

test("Verlorene automatische Reservierungsantwort erhält Thema, Wunschboxwahl und denselben Commitbeleg", async t => {
  const f = fixture(); t.after(() => f.control.reset()); await f.start();
  await f.control.setTopic("Ätherklänge nach Netzverlust"); await f.control.setWishbox(false);
  f.network.available = false; await f.elapse(60000);
  f.network.available = true; f.network.loseAcquire = true; await f.elapse(20000);
  assert.equal(f.control.view().confirmed, true);
  assert.equal(f.control.view().topic, "Ätherklänge nach Netzverlust");
  assert.equal(f.control.view().wishboxOpen, false);
  assert.equal(new Set(f.requests.filter(x => x.operation === "acquire").map(x => x.requestId)).size, 2);
});

test("Der echte Audio-Reconnect übersteht mehr als fünf Fehlschläge mit begrenztem Abstand", async () => {
  let attempts = 0, failed = false;
  const delays = [], statuses = [];
  const session = { stopping: false, encoder: { stdout: { resume() {} } },
    onStatus: value => statuses.push(value), waitForReconnect: async delay => delays.push(delay),
    connectToIcecast: async () => { if (++attempts <= 8) throw new Error("Isolierter Netzausfall"); return { socket: {}, monitor() {} }; },
    attachSourceWriter() {}, fail() { failed = true; } };
  await BroadcastSession.prototype.reconnect.call(session);
  assert.equal(failed, false); assert.equal(attempts, 9); assert.equal(session.status, "live");
  assert.deepEqual(delays, [1000, 2000, 5000, 10000, 20000, 30000, 30000, 30000, 30000]);
  assert.ok(statuses.every(value => !/von 5/.test(value.text)));
  let connected = false;
  const stopped = { stopping: false, onStatus() {}, waitForReconnect: async () => { stopped.stopping = true; },
    connectToIcecast: async () => { connected = true; }, fail() { assert.fail("Bewusster Stop ist kein Fehler"); } };
  await BroadcastSession.prototype.reconnect.call(stopped);
  assert.equal(connected, false, "Bewusster Stop verhindert jeden späteren Wiederverbindungsversuch");
});
