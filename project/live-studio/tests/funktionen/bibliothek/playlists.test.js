"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { maxGenreLength, decades, matchesTrack, genreValues, mainGroups, mainGroup } = require("../../../src/playlist-rules");
const { createLibraryIpc, sanitizePlaylistDefinitions } = require("../../../src/library-ipc");

async function main() {
  const handlers = new Map();
  let stored = { library: { playlists: [] } };
  const runtime = {
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    mediaFiles: new Map(), jingleFiles: new Map(),
    readStoredSettings: async () => structuredClone(stored),
    saveStoredSettings: async (update) => { stored.library = { ...stored.library, ...structuredClone(update.library) }; },
  };
  createLibraryIpc(runtime).register();
  const create = (input) => handlers.get("playlists:create")(null, input);

  const genres = ["Dream Pop", "Psytrance", "Goa", "Uh La La La", "Französischer Pop", "Pop; Rock", "Nü Jazz / Ätherklänge", "Folk, World, & Country", "日本の音楽"];
  for (const genre of genres) {
    const playlist = await create({ name: genre, type: "genre", value: ` ${genre} ` });
    assert.equal(playlist.value, genre, "freie Bezeichnungen bleiben unverändert");
    assert.ok(matchesTrack({ genre }, playlist));
    assert.ok(matchesTrack({ genres: ["Anderes Genre", genre.toLowerCase()] }, playlist));
  }
  const longest = await create({ name: "Langes Genre", type: "genre", value: "ü".repeat(maxGenreLength) });
  assert.equal(longest.value.length, 4096);
  for (const value of ["", "   ", null, 42, "x".repeat(maxGenreLength + 1), "Pop\u0000Rock"]) {
    await assert.rejects(create({ name: "Ungültig", type: "genre", value }), /Genre/);
  }
  assert.ok(matchesTrack({ genre: "Hip Hop" }, { type: "genre", value: "hip-hop" }), "Schreibweise trennt kein Genre");
  assert.equal(matchesTrack({ genre: "Pop-Rock" }, { type: "genre", value: "Pop; Rock" }), false, "Satzzeichen bleiben bedeutsam");
  const contract = JSON.parse(require("node:fs").readFileSync(require("node:path").join(__dirname, "../../../../contracts/genre-groups.examples.json"), "utf8"));
  for (const [group, examples] of Object.entries(contract.groups))
    for (const genre of examples) assert.equal(mainGroup(genre), group, `${genre} gehört zu ${group || "keiner Hauptgruppe"}`);
  assert.deepEqual([...mainGroups].sort(), Object.keys(contract.groups).filter(Boolean).sort());
  const family = await create({ name: "Alles Elektronische", type: "genre", value: "Dance & Electronic" });
  assert.ok(matchesTrack({ genres: ["Deep House"] }, family));
  assert.ok(matchesTrack({ genre: "Pop-Rock" }, { type: "genre", value: "Rock" }), "Untergenres fallen in ihre Hauptgruppe");
  assert.equal(matchesTrack({ genre: "Pop-Rock" }, { type: "genre", value: "Pop" }), false, "ein Titel gehört zu genau einer Hauptgruppe");
  assert.equal(matchesTrack({ genre: "Schlager" }, family), false);
  assert.equal(matchesTrack({ genre: "Deep House" }, { type: "genre", value: "House" }), false, "ein genaues Genre gilt genau");
  const psytrance = { type: "genre", value: "Psytrance" };
  assert.ok(matchesTrack({ genres: ["Electronic", "PSYTRANCE", "Techno"] }, psytrance));
  const literal = { genre: "Folk, World, & Country, Dream Pop", genres: ["Folk, World, & Country", "Dream Pop"] };
  assert.deepEqual(genreValues(literal), literal.genres);
  assert.ok(matchesTrack(literal, { type: "genre", value: "Dream Pop" }));
  assert.equal(matchesTrack(literal, { type: "genre", value: "World" }), false);
  assert.deepEqual(genreValues({ genre: "Nü Jazz / Ätherklänge; experimentell" }), ["Nü Jazz / Ätherklänge; experimentell"]);
  for (const genre of ["Trance", "Psytrance Remix", "Goa", "", "—", undefined]) {
    assert.equal(matchesTrack({ genre }, psytrance), false, "andere Genres werden nicht stillschweigend zugeordnet");
  }

  assert.equal(decades.length, 15);
  assert.equal(decades[0], 1950);
  assert.equal(decades.at(-1), 2090);
  for (const decade of decades) {
    const playlist = await create({ name: `Jahrzehnt ${decade}`, type: "decade", value: decade });
    for (const year of [decade + 1, decade + 9]) assert.ok(matchesTrack({ year }, playlist));
    for (const year of [decade - 1, decade, decade + 10, null, undefined, String(decade), decade + 0.5]) {
      assert.equal(matchesTrack({ year }, playlist), false, "nur die Jahre nach dem Jahrzehnt-Anker werden zugeordnet");
    }
    assert.ok(matchesTrack({ year: decade + 1 }, { type: "year", value: decade + 1 }), "ältere Jahr-Playlists bleiben kompatibel");
  }
  for (const value of [1940, 2100]) {
    await assert.rejects(create({ name: "Außerhalb", type: "decade", value }), /50ern bis zu den 2090ern/);
  }

  const own = await create({ name: "Eigene Auswahl", type: "manual", trackIds: ["test", "test"] });
  assert.deepEqual(own.trackIds, ["test"], "eigene Playlists bleiben nutzbar");
  createLibraryIpc(runtime).register();
  const restored = await handlers.get("playlists:load")();
  assert.equal(restored.length, genres.length + decades.length + 3, "abgewiesene Eingaben wurden nicht gespeichert");
  assert.equal(restored.find((item) => item.name === "Psytrance").value, "Psytrance");
  const legacy = { id: "legacy", name: "Bisherige Playlist", type: "genre", value: "Französischer Pop" };
  assert.deepEqual(sanitizePlaylistDefinitions([legacy]), [legacy], "bestehende Playlists werden nicht gelöscht");
  assert.ok(matchesTrack({ genre: "Französischer Pop" }, legacy));

  console.log(JSON.stringify({ arbitraryGenres: genres.length, structuredMultipleGenres: true, punctuationPreserved: true, fixedDecades: decades.length,
    exactGenreMatching: true, decadeBoundaries: true, invalidChoicesRejected: true,
    savedPlaylistsRestored: true, existingPlaylistsPreserved: true }, null, 2));
}

test("Playlistregeln vergleichen Genres nach Hauptgruppe und erhalten gespeicherte Playlists", main);
