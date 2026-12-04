"use strict";
// Verlangt das Benötigte selbst (siehe tests/hilfen/voraussetzungen.cjs).
require("node:test").before(() => { const v = require("../../hilfen/voraussetzungen.cjs"); v.ffmpeg(); });
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { Worker } = require("node:worker_threads");
const { spawnSync } = require("node:child_process");
const {
  validateRamp,
  parseRamp,
  projectRamp,
  selectRampRevision,
} = require("../../../src/ramp-contract");
const { audioIdentity, readRampMetadata } = require("../../../src/ramp-metadata");
const examples = require("../../../../contracts/ramp-v1.examples.json");
const {synchsafe,tag}=require("../../hilfen/ramp.fixture.cjs");
const payload = examples[0].payload;
const root = path.resolve(__dirname, "../../..");
const work = path.join(root, "../../build/live-studio/test-work/ramp-metadata");
const hash = (buffer) => createHash("sha256").update(buffer).digest("hex");

test("alle gemeinsam abgestimmten Datensätze und Nullregeln werden verstanden", () => {
  for (const example of examples)
    assert.deepEqual(validateRamp(example.payload), example.payload);
  assert.equal(projectRamp(payload, 5, 180).value, "≈ 0:13,4");
  assert.equal(projectRamp(examples[5].payload, 5, 180).value, "0:13,4");
  assert.equal(projectRamp(examples[1].payload, 0, 180).value, "Ab Beginn");
  assert.equal(projectRamp(examples[2].payload, 0, 180).value, "—");
  assert.equal(projectRamp(examples[3].payload, 0, 180).value, "Unsicher");
  assert.equal(projectRamp(examples[4].payload, 0, 180).value, "—");
});
test("unbekannte, widersprüchliche, zu große und doppelte JSON-Felder werden abgewiesen", () => {
  for (const update of [
    { schema: 2 },
    { rampMs: -1 },
    { rampMs: 180001 },
    { rampMs: null },
    { revision: 0 },
    { scope: "local" },
    { state: "corrected" },
    { updatedUtc: "morgen" },
    { modelSha256: "unbekannt" },
    { durationMs: Infinity },
    { extra: true },
  ])
    assert.throws(() => validateRamp({ ...payload, ...update }));
  assert.throws(
    () =>
      parseRamp(
        JSON.stringify(payload).replace('"schema":1', '"schema":1,"schema":1'),
      ),
    /doppelte/,
  );
  assert.throws(
    () =>
      parseRamp(
        JSON.stringify(payload).replace(
          '"schema":1',
          '"schema":1,"\\u0073chema":1',
        ),
      ),
    /doppelte/,
  );
  assert.throws(() => parseRamp(" ".repeat(8193)), /groß/);
});
test("Pause, Seek, Cue-In und getrennte Decks verwenden ausschließlich die absolute Dateiuhr", () => {
  assert.equal(projectRamp(payload, 5, 180).remainingMs, 13400);
  assert.deepEqual(projectRamp(payload, 5, 180), projectRamp(payload, 5, 180));
  assert.equal(projectRamp(payload, 16, 180).state, "ending");
  assert.equal(projectRamp(payload, 25, 180).remainingMs, 0);
  assert.equal(projectRamp(payload, 25, 180).value, "0:00,0");
  assert.equal(
    projectRamp({ ...payload, rampMs: 40000 }, 5, 180).remainingMs,
    35000,
  );
  assert.equal(projectRamp(null, 5, 180).value, "—");
  assert.equal(projectRamp(payload, 5, 10).value, "—");
});
test("Revisionen, gemeinsame Quelle und manuelle Korrekturen werden ohne PC-Zeitvergleich geschützt", () => {
  const current = { ...payload, revision: 3 };
  assert.equal(selectRampRevision(current, payload).ramp.revision, 3);
  assert.equal(
    selectRampRevision(current, { ...current, rampMs: 12300 }).issue,
    "conflict",
  );
  assert.equal(
    selectRampRevision(current, { ...current, audioSha256: "f".repeat(64) })
      .issue,
    "audio-changed",
  );
  assert.equal(
    selectRampRevision({ ...current, scope: "local", catalogId: null }, payload)
      .ramp.scope,
    "shared",
  );
  assert.equal(
    selectRampRevision(current, {
      ...payload,
      scope: "local",
      catalogId: null,
      revision: 9,
    }).ramp.scope,
    "shared",
  );
  assert.equal(
    selectRampRevision(examples[5].payload, { ...payload, revision: 4 }).ramp
      .origin,
    "manual",
  );
});
test("eine manuelle Korrektur schlägt die automatische Analyse auch über Quellgrenzen hinweg", () => {
  const manualLocal = { ...examples[5].payload, scope: "local", catalogId: null, revision: 1 };
  const automaticShared = { ...payload, revision: 7 };
  assert.equal(selectRampRevision(automaticShared, manualLocal).ramp.origin, "manual");
  assert.equal(selectRampRevision(automaticShared, manualLocal).ramp.scope, "local");
  assert.equal(selectRampRevision(manualLocal, automaticShared).ramp.origin, "manual");
  assert.equal(selectRampRevision(manualLocal, automaticShared).ramp.scope, "local");
  // Die Bindung an dieselbe Audiospur bleibt vorrangig.
  assert.equal(
    selectRampRevision(automaticShared, { ...manualLocal, audioSha256: "f".repeat(64) }).issue,
    "audio-changed",
  );
  // Zwischen zwei manuellen Korrekturen gilt weiterhin die bisherige Reihenfolge.
  const manualShared = { ...examples[5].payload, revision: 1 };
  assert.equal(selectRampRevision(manualLocal, manualShared).ramp.scope, "shared");
  assert.equal(selectRampRevision(manualShared, { ...manualLocal, revision: 9 }).ramp.scope, "shared");
});

test("der AudioBounds-Hash entspricht exakt der tagfreien gemeinsamen Referenz", async () => {
  await fs.mkdir(work, { recursive: true });
  const content = Buffer.from(
    "MPEG-Xing-LAME-und-Fremdbytes-bleiben-unverändert",
  );
  const id3 = Buffer.concat([
    Buffer.from("ID3"),
    Buffer.from([4, 0, 16]),
    synchsafe(3),
    Buffer.from("abc"),
    Buffer.alloc(10),
  ]);
  const ape = Buffer.alloc(64);
  ape.write("APETAGEX", 32);
  ape.writeUInt32LE(32, 44);
  ape.writeUInt32LE(0x80000000, 52);
  const extended = Buffer.alloc(227);
  extended.write("TAG+");
  const legacy = Buffer.alloc(128);
  legacy.write("TAG");
  const file = path.join(work, "bounds.mp3");
  await fs.writeFile(
    file,
    Buffer.concat([id3, content, ape, extended, legacy]),
  );
  assert.equal(await audioIdentity(file), hash(content));
  await fs.writeFile(
    file,
    Buffer.concat([
      Buffer.from("ID3"),
      Buffer.from([4, 0, 0, 127, 127, 127, 127]),
      content,
    ]),
  );
  await assert.rejects(audioIdentity(file), /ID3/);
});

test("echter ID3-Leser, große Cover, Offline-Cache und spätere Revision bleiben aufnahmegebunden", async () => {
  await fs.mkdir(work, { recursive: true });
  const original = path.join(work, "reference.mp3"),
    folder = path.join(work, "library");
  await fs.mkdir(folder, { recursive: true });
  const ffmpeg = path.join(root, "../../build/live-studio/ffmpeg-runtime/ffmpeg.exe");
  const encoded = spawnSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=2",
      "-codec:a",
      "libmp3lame",
      "-y",
      original,
    ],
    { windowsHide: true },
  );
  assert.equal(encoded.status, 0, String(encoded.stderr));
  const bytes = await fs.readFile(original),
    head = bytes.subarray(0, 10);
  const start =
    head.toString("ascii", 0, 3) === "ID3"
      ? 10 + (head[6] << 21) + (head[7] << 14) + (head[8] << 7) + head[9]
      : 0;
  const audio = bytes.subarray(start),
    audioSha256 = hash(audio);
  const ramp = {
    ...examples[5].payload,
    audioSha256,
    durationMs: 2038,
    analyzedUntilMs: 2000,
    rampMs: 1400,
  };
  const file = path.join(folder, "tagged.mp3");
  await fs.writeFile(
    file,
    Buffer.concat([tag(ramp, { largeCover: true }), audio]),
  );
  const before = await fs.readFile(file),
    { parseFile } = await import("music-metadata");
  let parsed = await parseFile(file, { skipCovers: true });
  assert.equal((await readRampMetadata(file, parsed.native)).ramp.rampMs, 1400);
  assert.deepEqual(
    await fs.readFile(file),
    before,
    "Studio liest persönliche Tags ausschließlich",
  );
  async function scan() {
    const worker = new Worker(
      path.join(root, "src/library-worker.js"),
      { workerData: { folder, cachePath: path.join(work, "cache.json") } },
    );
    return new Promise((resolve, reject) => {
      worker.on("error", reject);
      worker.on("message", (message) => {
        if (message.type === "complete") resolve(message.result);
        if (message.type === "error") reject(new Error(message.message));
      });
    });
  }
  assert.equal((await scan()).tracks[0].ramp.revision, 2);
  const reused = await scan();
  assert.equal(reused.cached, 1);
  assert.equal(reused.tracks[0].ramp.rampMs, 1400);
  await fs.writeFile(
    file,
    Buffer.concat([
      tag({ ...ramp, revision: 3, rampMs: 1200 }, { largeCover: true }),
      audio,
    ]),
  );
  const changed = await scan();
  assert.equal(changed.parsed, 1);
  assert.equal(changed.tracks[0].ramp.rampMs, 1200);
  await fs.writeFile(
    file,
    Buffer.concat([tag(ramp, { duplicate: true }), audio]),
  );
  parsed = await parseFile(file, { skipCovers: true });
  assert.equal(
    (await readRampMetadata(file, parsed.native)).rampIssue,
    "conflict",
  );
  await fs.writeFile(
    file,
    Buffer.concat([tag({ ...ramp, audioSha256: "f".repeat(64) }), audio]),
  );
  parsed = await parseFile(file, { skipCovers: true });
  assert.equal(
    (await readRampMetadata(file, parsed.native)).rampIssue,
    "audio-changed",
  );
});
