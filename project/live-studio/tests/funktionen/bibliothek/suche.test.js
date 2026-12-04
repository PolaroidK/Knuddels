"use strict";
const test = require("node:test");

test("Die Bibliothekssuche nutzt ihren Index je Titel und findet aktualisierte Angaben", () => {
const assert = require("node:assert/strict");
const { matchesTrack, normalizeQuery } = require("../../../src/library-search");

const track = {
  title: "Über den Wolken",
  artist: "Reinhard Mey",
  genre: "Liedermacher",
  album: "Die großen Erfolge",
};

assert.equal(matchesTrack(track, normalizeQuery("ÜBER DEN")), true, "Titel werden ohne Beachtung der Großschreibung gefunden");
assert.equal(matchesTrack(track, normalizeQuery("reinhard")), true, "Interpreten bleiben durchsuchbar");
assert.equal(matchesTrack(track, normalizeQuery("Liedermacher")), true, "Genres bleiben durchsuchbar");
assert.equal(matchesTrack(track, normalizeQuery("großen Erfolge")), true, "Alben bleiben durchsuchbar");
assert.equal(matchesTrack(track, normalizeQuery("nicht vorhanden")), false);
assert.equal(matchesTrack(null, normalizeQuery("titel")), false);
assert.equal(matchesTrack(track, normalizeQuery("")), true, "eine leere Suche zeigt alle Titel");

let metadataReads = 0;
const instrumentedTrack = Object.defineProperties({}, Object.fromEntries(["title", "artist", "genre", "album"].map((field) => [
  field,
  { get() { metadataReads += 1; return field === "title" ? "Cache-Test" : ""; } },
])));
assert.equal(matchesTrack(instrumentedTrack, normalizeQuery("cache")), true);
assert.equal(metadataReads, 4, "Suchdaten werden beim ersten Treffer einmal gelesen");
assert.equal(matchesTrack(instrumentedTrack, normalizeQuery("test")), true);
assert.equal(matchesTrack(instrumentedTrack, normalizeQuery("cache-test")), true);
assert.equal(metadataReads, 4, "weitere Eingaben verwenden den zwischengespeicherten Suchtext");

const refreshedTrack = { ...track, title: "Neue Fassung" };
assert.equal(matchesTrack(refreshedTrack, normalizeQuery("neue fassung")), true, "ein aktualisierter Katalog erhält einen frischen Index");
assert.equal(matchesTrack(refreshedTrack, normalizeQuery("über den wolken")), false);

console.log(JSON.stringify({
  titleArtistGenreAlbumSearch: true,
  germanCaseFolding: true,
  perTrackSearchIndexReused: true,
  refreshedTrackIndexedAgain: true,
  emptyQueryMatchesAll: true,
}, null, 2));
});
