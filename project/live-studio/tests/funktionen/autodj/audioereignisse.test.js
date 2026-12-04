"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createAudioEventBus, TRACK_ANALYSIS } = require("../../../src/audio-events");

function fakeApi() {
  const api = { audio: null, analysis: null, registrations: 0 };
  api.onAudioEvent = (callback) => { api.registrations++; api.audio = callback; };
  api.onTrackAnalysis = (callback) => { api.analysis = callback; };
  return api;
}

test("Audioereignisse erreichen ihre Abonnenten in Anmeldereihenfolge", () => {
  const api = fakeApi();
  const bus = createAudioEventBus({ api });
  const calls = [];
  bus.on("status", (message) => calls.push(["decks", message.decks.length]));
  bus.on("status", () => calls.push(["metadata"]));
  bus.on("engine-stopped", () => calls.push(["stopped"]));
  bus.on(TRACK_ANALYSIS, (update) => calls.push(["analysis", update.trackId]));
  assert.equal(api.audio, null, "vor dem Start wird nichts registriert");
  bus.start();
  bus.start();
  assert.equal(api.registrations, 1, "nur eine Registrierung bei der Audiokomponente");
  api.audio({ type: "status", decks: [{}, {}] });
  api.audio({ type: "engine-stopped" });
  api.audio({ type: "unbekannt" });
  api.audio(null);
  api.analysis({ trackId: "titel-1" });
  assert.deepEqual(calls, [["decks", 2], ["metadata"], ["stopped"], ["analysis", "titel-1"]]);
});

test("Abmelden eines Empfängers und ungültige Anmeldungen", () => {
  const api = fakeApi();
  const bus = createAudioEventBus({ api });
  let count = 0;
  const off = bus.on("ended", () => count++);
  bus.start();
  api.audio({ type: "ended", deck: "A" });
  off();
  api.audio({ type: "ended", deck: "A" });
  assert.equal(count, 1);
  assert.throws(() => bus.on("ended"), TypeError);
  assert.throws(() => bus.on(null, () => {}), TypeError);
});

test("fehlende Analysemeldungen der Schnittstelle sind zulässig", () => {
  const bus = createAudioEventBus({ api: { onAudioEvent() {} } });
  assert.doesNotThrow(() => bus.start());
});
