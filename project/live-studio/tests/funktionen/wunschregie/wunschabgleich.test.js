"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../../hilfen/wunschautomatik.cjs");
const {
  projectWishSchedule,
  nextWishActions,
} = require("../../../src/wish-schedule");
const wish = (id, position, ids) => ({
  submissionId: id,
  text: "Titel " + id,
  position,
  state: "queued",
  candidates: ids.map((id) => ({ id })),
});
const entry = (trackId, wishId = null) => ({ trackId, wishId });

test("gewöhnlich hinzugefügte Titel zeigen ihre tatsächlichen Warteschlangenplätze", () => {
  const wishes = [wish("a", 1, ["song"])],
    entries = [entry("other"), entry("song")];
  const before = JSON.stringify([wishes, entries]);
  const result = projectWishSchedule(wishes, entries, {}).get("a");
  assert.deepEqual(result.positions, [2]);
  assert.deepEqual(result.playing, []);
  assert.equal(JSON.stringify([wishes, entries]), before);
});
test("mehrere Aufnahmen und Wiederholungen bleiben mit ihren wirklichen Positionen sichtbar", () => {
  const result = projectWishSchedule(
    [wish("a", 1, ["live", "studio"])],
    [entry("live"), entry("unrelated"), entry("studio"), entry("live")],
    {},
  ).get("a");
  assert.deepEqual(result.positions, [1, 3, 4]);
});
test("eine ausdrückliche fremde Zuordnung wird nicht als eigene Wunschaufnahme ausgegeben", () => {
  const result = projectWishSchedule(
    [wish("a", 1, ["song"])],
    [entry("song", "b")],
    {},
  ).get("a");
  assert.deepEqual(result.positions, []);
});
test("tatsächliche Wiedergabe wird von bloßem Vorladen und Pausieren unterschieden", () => {
  const wishes = [wish("a", 1, ["song"])];
  assert.deepEqual(
    projectWishSchedule(wishes, [], {
      A: { trackId: "song", playing: false },
    }).get("a").playing,
    [],
  );
  assert.deepEqual(
    projectWishSchedule(wishes, [], {
      A: { trackId: "song", playing: true },
    }).get("a").playing,
    ["A"],
  );
  assert.equal(
    projectWishSchedule(wishes, [], {
      A: { trackId: "song", playing: false, position: 9, duration: 10 },
    }).get("a").completed,
    false,
  );
  assert.equal(
    projectWishSchedule(wishes, [], {
      A: { trackId: "song", playing: false, position: 10, duration: 10 },
    }).get("a").completed,
    true,
  );
});
test("eine abweichende lokale Reihenfolge wird für beide Wünsche benannt, ohne umzusortieren", () => {
  const entries = [entry("second"), entry("music"), entry("first")];
  const result = projectWishSchedule(
    [wish("a", 1, ["first"]), wish("b", 2, ["second"])],
    entries,
    {},
  );
  assert.match(result.get("a").warnings.join(), /Wunsch 2/);
  assert.match(result.get("b").warnings.join(), /Vor Wunsch 1/);
  assert.deepEqual(
    entries.map((e) => e.trackId),
    ["second", "music", "first"],
  );
});
test("unbekannte Reihenfolge und bereits laufende Titel erzeugen keine erfundene Kollision", () => {
  const a = wish("a", 1, ["first"]),
    b = wish("b", 2, ["second"]);
  a.orderUncertain = true;
  assert.deepEqual(
    projectWishSchedule([a, b], [entry("second"), entry("first")], {}).get("b")
      .warnings,
    [],
  );
  a.orderUncertain = false;
  assert.deepEqual(
    projectWishSchedule([a, b], [entry("second"), entry("first")], {
      A: { trackId: "first", playing: true },
    }).get("b").warnings,
    [],
  );
});
test("nur die drei regulären Stufen erscheinen passend zum bestätigten Stand", () => {
  const local = { positions: [2], playing: [], completed: false };
  assert.deepEqual(
    nextWishActions(wish("a", 1, ["song"]), local).map((a) => a[0]),
    ["accept"],
  );
  assert.deepEqual(
    nextWishActions(
      { ...wish("a", 2, ["song"]), state: "preparing" },
      { ...local, playing: ["A"] },
    ).map((a) => a[0]),
    ["done"],
  );
  assert.deepEqual(
    nextWishActions({ ...wish("a", 1, ["song"]), state: "playing" }, local).map(
      (a) => a[0],
    ),
    ["done"],
  );
  for (const state of ["pending", "done", "discarded", "expired"]) assert.deepEqual(nextWishActions({state},local),[],`${state} ist kein gespielter Wunsch`);
  assert.deepEqual(nextWishActions({...wish("a",1,[]),state:"received"},local),[["prepare","Vorbereitung"]]);
});

test("bereits übernommene Wünsche bleiben nach dem Deckwechsel erkennbar", () => {
  const item = { ...wish("a", 1, ["song"]), state: "received" };
  const local = projectWishSchedule([item], [], {}, ["a"]).get("a");
  assert.equal(local.takenOver, true);
  assert.equal(local.completed, false, "Übernommen bedeutet noch keinen bestätigten Abspielnachweis.");
  assert.deepEqual(nextWishActions(item, local).map(action => action[0]), ["prepare", "done"]);
  assert.equal(projectWishSchedule([item], [], {}).get("a").takenOver, false);
});
