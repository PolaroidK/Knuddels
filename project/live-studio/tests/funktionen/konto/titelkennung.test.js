"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createCloudTrackKey } = require("../../../src/cloud-track-key");

function main() {
  const metadata = { title: "Abendrot", artist: "Mischwerk", album: "Radio", genre: "Pop", duration: 183.42 };
  const first = createCloudTrackKey("music", "Album\\Track.mp3", 4_000_000, metadata);
  const sameFileOnOtherPc = createCloudTrackKey("music", "Album/Track.mp3", 4_000_000, { ...metadata, title: "ABENDROT" });
  assert.equal(first, sameFileOnOtherPc, "Der Abgleich darf keine absoluten Gerätepfade benötigen.");
  assert.notEqual(first, createCloudTrackKey("jingle", "Album/Track.mp3", 4_000_000, metadata));
  assert.notEqual(first, createCloudTrackKey("music", "Other/Track.mp3", 4_000_000, metadata));
  assert.notEqual(first, createCloudTrackKey("music", "Album/Track.mp3", 4_000_001, metadata));
  assert.notEqual(first, createCloudTrackKey("music", "Album/Track.mp3", 4_000_000, { ...metadata, artist: "Andere" }));
  assert.equal(first.length, 64);
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.throws(() => createCloudTrackKey("music", "track.mp3", Number.NaN, metadata));
  console.log(JSON.stringify({
    deviceIndependentRelativePath: true,
    kindPathSizeAndMetadataDisambiguation: true,
    localAbsolutePathNotIncluded: true,
    keyIsOpaqueSha256: true,
  }, null, 2));
}

test("Die Cloud-Titelkennung ist geräteunabhängig und unterscheidet Art und Pfad", main);
