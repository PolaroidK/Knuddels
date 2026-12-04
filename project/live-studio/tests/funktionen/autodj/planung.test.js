"use strict";
const test = require("node:test");

test("Der Auto-DJ plant Übergänge nach Analyse und wartet am Ende der Warteschlange", () => {
const assert = require("node:assert/strict");
const { decideAutoDjStep } = require("../../../src/auto-dj-scheduler");

function createDecks(activeDeckName, currentTrack, nextTrack, position, duration) {
  const incoming = activeDeckName === "A" ? "B" : "A";
  return {
    [activeDeckName]: { trackId: currentTrack, position, duration },
    [incoming]: { trackId: nextTrack, position: 0, duration },
  };
}

const activeDeckName = "A";
const currentTrack = "track-01";
const nextTrack = "track-02";
const preparedDecks = createDecks(activeDeckName, currentTrack, nextTrack, 5, 15);
assert.deepEqual(decideAutoDjStep({
  active: true,
  fading: false,
  queue: [nextTrack],
  activeDeckName,
  decks: preparedDecks,
  crossfadeSeconds: 8,
}), { action: "idle" }, "die Überblendung beginnt nicht zu früh");

preparedDecks.A.position = 7;
assert.deepEqual(decideAutoDjStep({
  active: true,
  fading: false,
  queue: [nextTrack],
  activeDeckName,
  decks: preparedDecks,
  crossfadeSeconds: 8,
}), { action: "transition", outgoing: "A", incoming: "B", trackId: nextTrack });

assert.equal(decideAutoDjStep({
  active: true,
  fading: false,
  queue: [nextTrack],
  activeDeckName,
  decks: preparedDecks,
  crossfadeSeconds: 8,
  trackExists: false,
}).action, "idle", "ein nicht mehr vorhandener Titel wird nicht übernommen");
assert.deepEqual(decideAutoDjStep({
  active: true,
  fading: false,
  queue: [nextTrack],
  activeDeckName,
  decks: createDecks(activeDeckName, currentTrack, "anderer-titel", 14, 15),
  crossfadeSeconds: 8,
}), { action: "prepare", deck: "B", trackId: nextTrack });
assert.equal(decideAutoDjStep({
  active: true,
  fading: false,
  queue: [nextTrack],
  activeDeckName,
  decks: preparedDecks,
  crossfadeSeconds: 0,
}).action, "idle", "ohne Überblendung wartet Auto-DJ auf das Titelende");
assert.equal(decideAutoDjStep({
  active: true,
  fading: false,
  queue: [nextTrack],
  activeDeckName,
  decks: preparedDecks,
  crossfadeSeconds: 0,
  ended: true,
}).action, "transition");

const queue = Array.from({ length: 20 }, (_, index) => `track-${String(index + 1).padStart(2, "0")}`);
const played = [queue.shift()];
let currentDeck = "A";
const decks = { A: { trackId: played[0], position: 7, duration: 15 }, B: { trackId: null, position: 0, duration: 15 } };
let transitions = 0;

while (queue.length) {
  const incoming = currentDeck === "A" ? "B" : "A";
  decks[incoming].trackId = queue[0];
  decks[incoming].position = 0;
  decks[incoming].autoDjManaged = true;
  const step = decideAutoDjStep({
    active: true,
    fading: false,
    queue,
    activeDeckName: currentDeck,
    decks,
    crossfadeSeconds: 8,
  });
  assert.equal(step.action, "transition", `Übergang ${transitions + 1} wird gestartet`);
  assert.equal(step.trackId, queue[0], "die Warteschlangenreihenfolge bleibt erhalten");
  queue.shift();
  currentDeck = step.incoming;
  played.push(step.trackId);
  transitions += 1;
  decks[currentDeck].position = 7;
  decks[currentDeck].trackId = played.at(-1);
}

assert.equal(transitions, 19, "20 Titel erzeugen 19 Übergänge");
assert.deepEqual(played, Array.from({ length: 20 }, (_, index) => `track-${String(index + 1).padStart(2, "0")}`));
assert.deepEqual(decideAutoDjStep({
  active: true,
  fading: false,
  queue,
  activeDeckName: currentDeck,
  decks,
  crossfadeSeconds: 8,
  ended: true,
}), { action: "wait" }, "nach dem letzten Titel bleibt Auto-DJ eingeschaltet und wartet auf Nachschub");

queue.push("nachschub");
const delayedPreparation = decideAutoDjStep({ active: true, fading: false, queue, activeDeckName: currentDeck,
  decks, crossfadeSeconds: 0, ended: true });
assert.equal(delayedPreparation.action, "prepare", "Nachschub nach einer Pause wird vorbereitet");
decks[delayedPreparation.deck] = { trackId: "nachschub", position: 0.25, duration: 15,
  playing: false, autoDjManaged: true, autoDjPrepared: true };
assert.equal(decideAutoDjStep({ active: true, fading: false, preparing: true, queue, activeDeckName: currentDeck,
  decks, crossfadeSeconds: 0, ended: true }).action, "idle", "ein laufender Ladevorgang wird nicht überholt");
assert.equal(decideAutoDjStep({ active: true, fading: false, queue, activeDeckName: currentDeck,
  decks, crossfadeSeconds: 0, ended: true }).action, "transition", "vorbereiteter Nachschub startet auch bei einem Decoder-Vorlauf");
assert.equal(decideAutoDjStep({
  active: true,
  fading: true,
  queue: [nextTrack],
  activeDeckName,
  decks: preparedDecks,
  crossfadeSeconds: 8,
}).action, "idle", "während einer laufenden Überblendung startet kein zweiter Übergang");

const cueDecks = createDecks("A", currentTrack, nextTrack, 84, 100);
const cuePlan = { startAt: 85, endAt: 90, seconds: 5, cueIn: 2, analyzed: true };
assert.equal(decideAutoDjStep({ active: true, fading: false, queue: [nextTrack], activeDeckName: "A",
  decks: cueDecks, crossfadeSeconds: 8, transitionPlan: cuePlan }).action, "idle", "keine verfrühte Überblendung vor dem analysierten Ausklang");
cueDecks.A.position = 85;
const cueStep = decideAutoDjStep({ active: true, fading: false, queue: [nextTrack], activeDeckName: "A",
  decks: cueDecks, crossfadeSeconds: 8, transitionPlan: cuePlan });
assert.equal(cueStep.action, "transition"); assert.deepEqual(cueStep.plan, cuePlan);
assert.equal(decideAutoDjStep({ active: true, fading: false, queue: [nextTrack], activeDeckName: "A",
  decks: cueDecks, crossfadeSeconds: 0, transitionPlan: { ...cuePlan, startAt: 100, endAt: 100, seconds: 0 } }).action,
"idle", "ausgeschaltete Überblendung schneidet den Titel nicht am analysierten Cue-Out ab");

const hardScheduledPlan = { startAt: 100, endAt: 100, seconds: 0, cueIn: 0, schedule: true };
cueDecks.A.playing = true;
cueDecks.A.position = 99.3;
assert.equal(decideAutoDjStep({ active: true, fading: false, queue: [nextTrack], activeDeckName: "A",
  decks: cueDecks, crossfadeSeconds: 3, transitionPlan: hardScheduledPlan }).action, "idle");
cueDecks.A.position = 99.6;
assert.equal(decideAutoDjStep({ active: true, fading: false, queue: [nextTrack], activeDeckName: "A",
  decks: cueDecks, crossfadeSeconds: 3, transitionPlan: hardScheduledPlan }).action, "transition",
"ein harter Übergang wird vorab im Audioprozess geplant, ohne den laufenden Titel früher zu beenden");

console.log(JSON.stringify({
  transitionRules: "passed",
  longQueueTitles: played.length,
  repeatedCrossfades: transitions,
  queueOrderPreserved: true,
  waitAfterQueueEnd: true,
  lateQueueRefillStarts: true,
  analyzedCueTiming: true,
}, null, 2));
});
