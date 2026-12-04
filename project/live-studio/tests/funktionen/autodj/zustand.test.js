"use strict";
const test = require("node:test");

test("Jeder angenommene Sendestart aktiviert den Auto-DJ genau einmal", () => {
const assert = require("node:assert/strict");
const { createAutoDjState } = require("../../../src/auto-dj-state");

const state = createAutoDjState();
assert.equal(state.onLiveAccepted({ wasConnecting: true, hasTrack: false }), "start", "auch ein bestätigter leerer Live-Start aktiviert Auto-DJ");
assert.equal(state.beginStart(), true);
assert.equal(state.beginStart(), false);
assert.equal(state.onLiveAccepted({ wasConnecting: true, hasPlayingDeck: false, hasTrack: true }), "already-running");
state.finishStart(true);
assert.equal(state.active, true);
assert.equal(state.reconnect(), true);
assert.equal(state.onLiveAccepted({ wasConnecting: false, hasPlayingDeck: false, hasTrack: true }), "unchanged");
assert.equal(state.active, true);
state.stop();
assert.equal(state.active, false);
assert.equal(state.onLiveAccepted({ wasConnecting: true, hasPlayingDeck: true, hasTrack: true }), "start", "ein manuell spielendes Deck erhält die automatische Nachbelegung");
assert.equal(state.active, false);
state.stop();
assert.equal(state.onLiveAccepted({ wasConnecting: true, hasPlayingDeck: false, hasTrack: true }), "start");
assert.equal(state.beginStart(), true);
state.finishStart(false);
assert.equal(state.active, false);
assert.equal(state.starting, false);

console.log(JSON.stringify({
  enablesEvenWithEmptyQueue: true,
  preservesRunAcrossReconnect: true,
  avoidsDuplicateStartWithPlayingDeck: true,
  rejectsDuplicateStartWhileStarting: true,
  armsAutomationForPlayingDeck: true,
  failedStartReturnsToIdle: true,
}));
});
