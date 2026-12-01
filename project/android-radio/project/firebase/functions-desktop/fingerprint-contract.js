"use strict";
const { createHash } = require("node:crypto");
const failure = (status, code, retryAfterMs) => Object.assign(new Error("Die Aufnahme konnte gerade nicht recherchiert werden."), { status, code, ...(retryAfterMs ? { retryAfterMs } : {}) });
const uuid = value => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const object = value => value && typeof value === "object" && !Array.isArray(value);
const text = value => typeof value === "string" && value.length > 0 && value.length <= 4096;

function validateLookup(input) {
  if (!object(input) || Object.keys(input).length !== 3 || !["requestId", "fingerprint", "duration"].every(key => Object.hasOwn(input, key))
    || !uuid(input.requestId) || !Number.isSafeInteger(input.duration) || input.duration < 1 || input.duration > 604800
    || typeof input.fingerprint !== "string" || input.fingerprint.length > 131072
    || !/^[A-Za-z0-9_-]+={0,2}$/.test(input.fingerprint)) throw failure(400, "invalid_lookup");
  const unpadded = input.fingerprint.replace(/=+$/, ""), padding = input.fingerprint.length - unpadded.length;
  if (unpadded.length % 4 === 1 || padding && (input.fingerprint.length % 4 !== 0 || padding !== (4 - unpadded.length % 4) % 4))
    throw failure(400, "invalid_lookup");
  return { requestId: input.requestId, duration: input.duration,
    fingerprintSha256: createHash("sha256").update(input.fingerprint, "utf8").digest("hex") };
}
function sanitizeLookup(value) {
  const invalid = () => { throw failure(502, "lookup_unavailable"); };
  if (!object(value) || value.status !== "ok" || !Array.isArray(value.results) || value.results.length > 20) invalid();
  return { status: "ok", results: value.results.map(result => {
    if (!object(result) || !uuid(result.id) || !Number.isFinite(result.score) || result.score < 0 || result.score > 1) invalid();
    const clean = { id: result.id, score: result.score };
    if (Object.hasOwn(result, "recordings")) {
      if (!Array.isArray(result.recordings) || result.recordings.length > 50) invalid();
      clean.recordings = result.recordings.map(recording => {
        if (!object(recording) || !uuid(recording.id)) invalid();
        const row = { id: recording.id };
        if (Object.hasOwn(recording, "title")) { if (!text(recording.title)) invalid(); row.title = recording.title; }
        if (Object.hasOwn(recording, "duration")) {
          if (!Number.isFinite(recording.duration) || recording.duration < 0 || recording.duration > 604800) invalid();
          row.duration = recording.duration;
        }
        if (Object.hasOwn(recording, "artists")) {
          if (!Array.isArray(recording.artists) || recording.artists.length > 50) invalid();
          row.artists = recording.artists.map(artist => {
            if (!object(artist) || !text(artist.name) || Object.hasOwn(artist, "id") && !uuid(artist.id)) invalid();
            return { name: artist.name, ...(Object.hasOwn(artist, "id") ? { id: artist.id } : {}) };
          });
        }
        if (Object.hasOwn(recording, "isrcs")) {
          if (!Array.isArray(recording.isrcs) || recording.isrcs.length > 100
            || !recording.isrcs.every(code => typeof code === "string" && /^[A-Za-z0-9-]{1,64}$/.test(code))) invalid();
          row.isrcs = [...recording.isrcs];
        }
        return row;
      });
    }
    return clean;
  }) };
}
module.exports = { failure, validateLookup, sanitizeLookup };
