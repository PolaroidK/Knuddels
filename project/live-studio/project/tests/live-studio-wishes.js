"use strict";
const assert = require("node:assert/strict");
const { createLibraryIndex, projectWishes, createWishController } = require("../src/live-studio-wishes");

module.exports = async function testWishes() {
  // Backend-Schema und dauerhafte Projektion werden im führenden Backend unter project/android-radio/project/firebase geprüft.
  const library = [{ id: "a", artist: "Grüße", title: "Über den Wolken" }];
  const wishes = [{ submissionId: "wish-1", state: "queued", position: 2, text: "Grüße – Über den Wolken" }, { submissionId: "wish-2", text: "Neue Band - Neuer Titel", state: "queued", position: 1 },
    { submissionId: "legacy", state: "received", position: null }];
  let projected = projectWishes(wishes, createLibraryIndex(library));
  assert.deepEqual(projected.map(wish => wish.submissionId), ["wish-2", "wish-1", "legacy"]);
  assert.deepEqual(projected.map(wish => wish.match), ["missing", "available", "unknown"]);
  library.push({ id: "b", artist: "Neue Band", title: "Neuer Titel" });
  projected = projectWishes(wishes, createLibraryIndex(library));
  assert.equal(projected.filter(wish => wish.match === "missing").length, 0);
  library.pop(); assert.equal(projectWishes(wishes, createLibraryIndex(library))[0].match, "missing");
  library[0].title = "Anderer Titel"; assert.equal(projectWishes(wishes, createLibraryIndex(library))[1].match, "missing");
  const ahaIndex = createLibraryIndex([{ id: 'original', artist: 'a-ha', title: 'Take on Me' },
    { id: 'live', artist: 'a-ha', title: 'Take on Me (Live)' }]);
  for (const text of ['aha -take on me', 'AHA - Take on Me', 'Aha - Take on me', 'a-ha – TAKE ON ME']) {
    const matched = projectWishes([{ submissionId: 'case', state: 'queued', position: 1, text }], ahaIndex)[0];
    assert.equal(matched.match, 'available'); assert.deepEqual(matched.candidates.map(row => row.id), ['original']);
  }
  const separateWords = createLibraryIndex([{ id: 'different', artist: 'Band', title: 'Blue Moon Day' }]);
  assert.equal(projectWishes([{ submissionId: 'case', state: 'queued', position: 1, text: 'Band - Blue Monday' }], separateWords)[0].match, 'missing');
  const joinedTitle = createLibraryIndex([{ id: "joined-title", artist: "Band", title: "BlueMoonDay" }]);
  assert.deepEqual(projectWishes([{ submissionId: "boundaries", text: "Band - Blue Moon Day" }], joinedTitle)[0].candidates, [], "Nur der Interpret darf ohne Wortgrenzen verglichen werden");

  const recordings = [
    { id: "rufus", artist: "Rufus & Chaka Khan", title: "Ain’t Nobody" },
    { id: "rufus-live", artist: "Rufus & Chaka Khan", title: "Ain’t Nobody (Live)" },
    { id: "swapped", artist: "Über den Wolken", title: "Grüße" },
    { id: "accent", artist: "Beyoncé feat. JAY-Z", title: "Déjà Vu" },
    { id: "band", artist: "AHA", title: "Take on Me" },
    { id: "short-title", artist: "Beispielstimme", title: "Hello" },
  ];
  const before = JSON.stringify(recordings), spellingIndex = createLibraryIndex(recordings);
  const find = text => projectWishes([{ submissionId: "spelling", state: "queued", position: 1, text }], spellingIndex)[0];
  for (const text of ["Ain't nobody - Rufus & Chaka Khan", "RUFUS and CHAKA KHAN — Aint Nobody", "  Ain’t  Nobody  –  Rufus & Chaka Khan "])
    assert.deepEqual(find(text).candidates.map(track => track.id), ["rufus"], text);
  assert.deepEqual(find("Grüsse – Über den Wolken").candidates.map(track => track.id), ["swapped"]);
  assert.deepEqual(find("BEYONCE ft JAY-Z - De\u0301ja\u0300 Vu").candidates.map(track => track.id), ["accent"]);
  assert.deepEqual(find("a-ha – Take on Me").candidates.map(track => track.id), ["band"]);
  for (const text of ["Ain't nobody - Rufus & Chake Khan", "Rufus & Chaka Khan - Ain't Nobdoy", "Ain't Nobody - Rufs & Chake Khan", "Rufus & Chake Khan - Ain't Nobdoy"]) {
    assert.equal(find(text).match, "suggested");
    assert.deepEqual(find(text).candidates, [], "Tippfehler dürfen keine automatische Bindung erzeugen");
    assert.deepEqual(find(text).suggestions.map(track => track.id), ["rufus"]);
  }
  assert.equal(find("Rufus & Chaka Khan - Ain't Nobody (Remix)").match, "missing", "Versionszusätze bleiben verbindlich");
  assert.equal(find("Andere Band - Ain't Nobody").match, "missing");
  assert.deepEqual(find("Beispielstimme - Helo").suggestions.map(track => track.id), ["short-title"], "auch kurze Titel mit fehlendem Buchstaben werden vorgeschlagen");
  assert.deepEqual(find("AHB - Take on Me").suggestions.map(track => track.id), ["band"], "auch kurze Interpretennamen dürfen einen Tippfehler enthalten");
  assert.equal(JSON.stringify(recordings), before, "Originalmetadaten bleiben unverändert");
  createLibraryIndex([{ ...recordings[0], id: "second-copy" }], spellingIndex);
  assert.deepEqual(find("Ain't Nobody - Rufus & Chaka Khan").candidates.map(track => track.id), ["rufus", "second-copy"]);
  assert.deepEqual(find("Ain't Nobody - Rufus & Chake Khan").suggestions.map(track => track.id), ["rufus", "second-copy"]);

  const emissions = [], pending = [], scheduled = [];
  const controller = createWishController({ load: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
    onChange: state => emissions.push(state), schedule: callback => { scheduled.push(callback); return callback; }, cancel() {} });
  controller.setIdentity("first"); controller.setIdentity(""); pending.shift().resolve(wishes);
  await new Promise(resolve => setImmediate(resolve)); assert.equal(emissions.at(-1).wishes.length, 0);
  controller.setIdentity("second"); pending.shift().resolve(wishes);
  await new Promise(resolve => setImmediate(resolve)); assert.equal(emissions.at(-1).status, "current");
  scheduled.shift()(); pending.shift().reject(new Error("offline"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(emissions.at(-1).status, "error"); assert.equal(emissions.at(-1).wishes.length, 3);
  scheduled.shift()(); pending.shift().resolve([]);
  await new Promise(resolve => setImmediate(resolve)); assert.equal(emissions.at(-1).wishes.length, 0);
  controller.dispose();
  console.log("Studio-Wünsche: Bibliotheksabgleich, Normalisierung, Aktualität, Fehler und Anmeldewechsel bestanden.");
};
