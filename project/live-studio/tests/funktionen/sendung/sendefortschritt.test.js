"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { BroadcastProgress, createSourceWriter } = require("../../../src/broadcast-progress");

test("Nur frischer PCM- und MP3-Fortschritt bestätigt, auch bei Stille", () => {
  let now = 0, id = 0;
  const p = new BroadcastProgress({ now: () => now, randomId: () => String(++id) });
  p.pcm(800); p.source(100, null);
  assert.equal(p.sample(), null);
  const generation = p.begin();
  p.pcm(7); p.source(100, generation);
  assert.equal(p.sample(), null, "Unvollständige PCM-Frames reichen nicht");
  p.pcm(1);
  assert.deepEqual(p.sample(), { connectionGeneration: generation,
    evidence: { confirmationSeq: 1, pcmFrames: 1, sourceAudioBytes: 100, progressAgeMs: 0 } });
  assert.equal(p.sample(), null, "Ein alter Stand wird nicht erneut bestätigt");
  p.pcm(8);
  assert.equal(p.sample(), null, "PCM allein reicht nicht");
  now = 5001; p.source(100, generation);
  assert.equal(p.sample(), null, "Alter PCM-Fortschritt verlängert keine Sitzung");
  p.pcm(8);
  assert.equal(p.sample().evidence.confirmationSeq, 2);
  const next = p.begin();
  p.pcm(8); p.source(100, generation);
  assert.equal(p.sample(), null, "Verspäteter Schreibabschluss gehört zur alten Verbindung");
  p.source(100, next);
  assert.equal(p.sample().evidence.confirmationSeq, 3);
  p.invalidate();
  assert.equal(p.sample(), null);
});

test("Source-Nutzbytes zählen erst nach lokalem Schreibabschluss, Rückstau bleibt erhalten", async () => {
  const callbacks = [], writes = [], counted = [];
  const socket = { write(chunk, done) { writes.push(chunk); callbacks.push(done); } };
  const writer = createSourceWriter(socket, bytes => counted.push(bytes));
  const errors = []; writer.on("error", error => errors.push(error));
  assert.equal(writer.write(Buffer.alloc(20000)), false);
  writer.write(Buffer.alloc(40));
  assert.equal(writes.length, 1);
  assert.deepEqual(counted, []);
  callbacks.shift()();
  assert.deepEqual(counted, [20000]);
  assert.equal(writes.length, 2);
  callbacks.shift()(new Error("Isolierter Socketfehler"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(counted, [20000]);
  assert.equal(errors.length, 1);
});
