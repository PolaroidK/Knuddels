"use strict";
const { exact, fail } = require("./shared-music-contract");
const { HASH_ALGORITHM } = require("./shared-ramp");

const VALUE_KEYS = ["title", "artist", "genres", "year", "metadataReviewed"];
function tagValues(values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null));
}
function validateTags(id, tags) {
  const invalid = () => { throw fail(400, "invalid_tags", "Die gemeinsamen Tagangaben sind ungültig."); };
  if (!exact(tags, ["schema", "scope", "catalogId", "audioHashAlgorithm", "audioSha256", "revision", "values"])
    || tags.schema !== 1 || tags.scope !== "shared" || tags.catalogId !== id || tags.audioHashAlgorithm !== HASH_ALGORITHM
    || typeof tags.audioSha256 !== "string" || !/^[a-f0-9]{64}$/.test(tags.audioSha256)
    || !Number.isSafeInteger(tags.revision) || tags.revision < 1 || tags.revision > 2147483647
    || !tags.values || typeof tags.values !== "object" || Array.isArray(tags.values)
    || !Object.keys(tags.values).every(key => VALUE_KEYS.includes(key))
    || Object.keys(tagValues(tags.values)).length === 0 || Buffer.byteLength(JSON.stringify(tags), "utf8") > 16384) invalid();
  for (const [key, value] of Object.entries(tags.values)) {
    if (["title", "artist"].includes(key) && !(typeof value === "string" && value.trim().length > 0 && value.length <= 4096)) invalid();
    // Genres sind offene Angaben; Vorschlagslisten begrenzen keine vorhandenen Tags.
    if (key === "genres" && !(Array.isArray(value) && value.every(genre => typeof genre === "string"
      && genre.trim().length > 0 && genre.length <= 4096))) invalid();
    if (key === "year" && !(Number.isSafeInteger(value) && value >= 0 && value <= 9999)) invalid();
    if (key === "metadataReviewed" && value !== null && typeof value !== "boolean") invalid();
  }
  return tags;
}
function rebindTags(tags, audioSha256) {
  if (!tags || tags.audioSha256 === audioSha256) return tags ?? null;
  if (tags.revision >= 2147483647) throw fail(409, "tags_changed", "Die gemeinsame Tagrevision kann nicht weitergeschrieben werden.");
  return { ...tags, audioSha256, revision: tags.revision + 1 };
}
module.exports = { tagValues, validateTags, rebindTags };
