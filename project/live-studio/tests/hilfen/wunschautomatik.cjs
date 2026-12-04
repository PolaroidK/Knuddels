"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createWishAutomation } = require("../../src/wish-automation");
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  const state = { enabled: true, pending: false, entries: [], departedWishIds: [], decks: {},
    wishes: [{ submissionId: "wish-a", state: "received", position: 1, wishRevision: 1, candidates: [{ id: "song" }] }] };
  const calls = [];
  const controller = createWishAutomation({ getState: () => state, begin: async (...args) => { calls.push(args); state.pending = true; } });
  return { state, calls, update: controller.update };
}
test("angenommen und in der Warteschlange ergibt Vorbereitung; der Eingang allein genügt nicht", async () => {
  const f = fixture();
  f.update(); await tick(); assert.equal(f.calls.length, 0);
  f.state.entries = [{ trackId: "song", wishId: null }];
  f.state.wishes[0].state = "queued";
  f.update(); await tick(); assert.equal(f.calls.length, 0);
  f.state.wishes[0].state = "received";
  f.update(); await tick(); assert.equal(f.calls[0][1], "prepare");
});
test("nur aktive Wiedergabe auf Deck A oder B ergibt Gespielt, unabhängig von der lokalen Aufnahme", async () => {
  for (const name of ["A", "B"]) for (const wishState of ["queued", "received", "preparing", "playing"]) {
    const f = fixture(); f.state.wishes[0].state = wishState;
    f.state.decks[name] = { trackId: "song", playing: false, position: 10, duration: 10 };
    f.update(); await tick(); assert.equal(f.calls.length, 0, "Laden, Pause und Endposition sind kein Abspielnachweis");
    f.state.decks[name].playing = true;
    f.update(); await tick(); assert.equal(f.calls[0][1], "done");
    for (let i = 0; i < 30; i++) f.update();
    await tick(); assert.equal(f.calls.length, 1, "Deckstatus erzeugt keinen doppelten Auftrag");
  }
});
test("wartender Auftrag verliert die aktive Wiedergabe auch beim Deckwechsel nicht", async () => {
  const f = fixture(); f.state.pending = true;
  f.state.decks.A = { trackId: "song", playing: true };
  f.update(); f.state.decks.A = { trackId: "next", playing: true }; f.update();
  await tick(); assert.equal(f.calls.length, 0);
  f.state.pending = false; f.update(); await tick(); assert.equal(f.calls[0][1], "done");
});
test("beide laufenden Decks werden über den einzelnen Auftragskanal nacheinander bestätigt", async () => {
  const f = fixture();
  f.state.wishes.push({ ...f.state.wishes[0], submissionId: "wish-b", candidates: [{ id: "second" }] });
  f.state.decks = { A: { trackId: "song", playing: true }, B: { trackId: "second", playing: true } };
  f.update(); await tick(); assert.equal(f.calls.length, 1);
  f.state.wishes.shift(); f.state.pending = false; f.update(); await tick();
  assert.deepEqual(f.calls.map(call => call.slice(0, 2)), [["wish-a", "done"], ["wish-b", "done"]]);
});
test("mehrdeutige Aufnahmen benötigen eine ausdrückliche Zuordnung, die den Deckwechsel übersteht", async () => {
  const f = fixture(); f.state.wishes[0].candidates.push({ id: "live" });
  f.state.decks.B = { trackId: "song", playing: true }; f.update(); await tick(); assert.equal(f.calls.length, 0);
  f.state.entries = [{ wishId: "wish-a", trackId: "live" }];
  f.state.decks.B.playing = false; f.state.wishes[0].state = "preparing"; f.update();
  f.state.entries = []; f.state.departedWishIds = ["wish-a"];
  f.state.decks.B = { trackId: "live", playing: true }; f.update(); await tick();
  assert.equal(f.calls[0][1], "done");
});
test("fehlende Freigabe, entfernte Wünsche, Jingles und unklare Reihenfolge lösen nichts aus", async () => {
  for (const mutate of [f => { f.state.enabled = false; }, f => { f.state.wishes = []; },
    f => { f.state.decks.A.isJingle = true; }, f => { f.state.wishes[0].orderUncertain = true; },
    f => { f.state.wishes[0].state = "discarded"; }]) {
    const f = fixture(); f.state.decks.A = { trackId: "song", playing: true }; mutate(f); f.update(); await tick();
    assert.equal(f.calls.length, 0);
  }
});
test("Abmeldung verwirft vorgemerkte Beobachtungen und unbeantwortete Versuche fluten Firebase nicht", async () => {
  const f = fixture(); f.state.decks.A = { trackId: "song", playing: true };
  f.update(); f.state.enabled = false; f.update(); f.state.enabled = true; f.state.decks = {};
  await tick(); assert.equal(f.calls.length, 0);
  f.state.decks.A = { trackId: "song", playing: true }; f.update(); await tick();
  f.state.pending = false; f.update(); await tick(); assert.equal(f.calls.length, 1);
  f.state.wishes[0].wishRevision++; f.update(); await tick(); assert.equal(f.calls.length, 2);
});
