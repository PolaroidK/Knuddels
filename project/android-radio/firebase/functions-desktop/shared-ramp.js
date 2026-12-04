"use strict";
const { fail, exact } = require("./shared-music-contract");
const FIELDS = ["schema", "scope", "catalogId", "audioHashAlgorithm", "audioSha256", "state", "rampMs", "durationMs", "analyzedUntilMs", "uncertaintyMs", "method", "modelSha256", "analysisVersion", "origin", "revision", "updatedUtc"];
const HASH_ALGORITHM = "mp3-audiobounds-sha256-v1";
const hash = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const integer = (value, minimum, maximum) => Number.isSafeInteger(value) && value >= minimum && value <= maximum;
const identifier = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(value);
function validateRamp(id, ramp) {
  const invalid = () => { throw fail(400, "invalid_ramp", "Die Ramp-Angaben sind ungültig."); };
  if (!exact(ramp, FIELDS) || Buffer.byteLength(JSON.stringify(ramp), "utf8") > 8192
    || ramp.schema !== 1 || ramp.scope !== "shared" || ramp.catalogId !== id || ramp.audioHashAlgorithm !== HASH_ALGORITHM || !hash(ramp.audioSha256)
    || !["estimated", "corrected", "candidate", "uncertain", "not-detected-in-scan", "unavailable"].includes(ramp.state)
    || !integer(ramp.durationMs, 1, 604800000) || !integer(ramp.analyzedUntilMs, 0, ramp.durationMs)
    || !integer(ramp.revision, 1, 2147483647) || typeof ramp.updatedUtc !== "string"
    // Gemeinsamer Vertrag mit Live Studio und Musikredaktion: höchstens 7 Nachkommastellen (.NET-Ticks).
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z$/.test(ramp.updatedUtc) || !Number.isFinite(Date.parse(ramp.updatedUtc))) invalid();
  if (ramp.rampMs === null ? ramp.uncertaintyMs !== null
    : !integer(ramp.rampMs, 0, Math.min(ramp.durationMs, ramp.analyzedUntilMs)) || !integer(ramp.uncertaintyMs, 0, ramp.durationMs)) invalid();
  if (["estimated", "corrected"].includes(ramp.state) && ramp.rampMs === null
    || ["not-detected-in-scan", "unavailable"].includes(ramp.state) && ramp.rampMs !== null) invalid();
  if (ramp.state === "corrected") {
    if (ramp.origin !== "manual" || ramp.method !== "manual" || ramp.analysisVersion !== "manual-v1" || ramp.modelSha256 !== null) invalid();
  } else {
    if (ramp.origin !== "automatic") invalid();
    if (ramp.state === "unavailable") {
      if (ramp.method !== null || ramp.analysisVersion !== null || ramp.modelSha256 !== null || ramp.analyzedUntilMs !== 0) invalid();
    } else if (!identifier(ramp.method) || !identifier(ramp.analysisVersion) || !hash(ramp.modelSha256)) invalid();
  }
  return ramp;
}
function strictJson(text) {
  const value = JSON.parse(text), frames = [], tokens = /"(?:[^"\\]|\\.)*"|[{}\[\]]/g;
  for (const token of text.matchAll(tokens)) {
    const word = token[0];
    if (word === "{") frames.push(new Set());
    else if (word === "[") frames.push(null);
    else if (word === "}" || word === "]") frames.pop();
    else if (/^\s*:/.test(text.slice(token.index + word.length)) && frames.at(-1)) {
      const key = JSON.parse(word), keys = frames.at(-1);
      if (keys.has(key)) throw fail(400, "invalid_music", "Doppelte JSON-Schlüssel sind nicht zulässig.");
      keys.add(key);
    }
  }
  return value;
}
module.exports = { HASH_ALGORITHM, validateRamp, strictJson };
