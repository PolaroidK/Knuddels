"use strict";
const { isDeepStrictEqual } = require("node:util");
const { validTagHulls } = require("./shared-mp3-tags");
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const hash = value => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
const exact = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const ENTRY_KEYS = ["title", "artist", "storageLocation", "downloadObject", "downloadSha256", "downloadFileName", "downloadSize", "audioMetadata"];
const AUDIO_KEYS = ["downloadObject", "downloadSha256", "downloadSize"];
const METADATA_KEYS = ["title", "artist", "storageLocation", "downloadFileName"];

function parseMetadata(text) {
  if (text === "") return null;
  if (typeof text !== "string" || text.length > 180000) throw fail(400, "invalid_music", "Die gemeinsamen Musikdaten sind ungültig.");
  let value;
  try { value = JSON.parse(text); } catch { throw fail(400, "invalid_music", "Die gemeinsamen Musikdaten sind nicht lesbar."); }
  if (!value || Array.isArray(value) || value.Version !== 1 || !hash(value.AudioHash) || !hash(value.FileHash)
    || !Number.isSafeInteger(value.FileSize) || value.FileSize <= 0 || value.FileSize > 5368709120
    || ![value.Prefix, value.Suffix].every(part => typeof part === "string"
      && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(part))
    || Buffer.from(value.Prefix, "base64").length + Buffer.from(value.Suffix, "base64").length > 65536
    || value.Processing != null && (typeof value.Processing !== "object" || Array.isArray(value.Processing)
      || !hash(value.Processing.Hash) || value.Processing.Hash.toLowerCase() !== value.FileHash.toLowerCase()
      || !["Title", "Artist"].every(key => typeof value.Processing[key] === "string")
      || !Array.isArray(value.Processing.Genres) || !value.Processing.Genres.every(genre => typeof genre === "string")
      || value.Processing.Classification != null && (typeof value.Processing.Classification !== "object" || Array.isArray(value.Processing.Classification))))
    throw fail(400, "invalid_music", "Die gemeinsamen Musikdaten sind unvollständig.");
  if (!validTagHulls(Buffer.from(value.Prefix, 'base64'), Buffer.from(value.Suffix, 'base64')))
    throw fail(400, "invalid_music", "Die Taghülle enthält Daten außerhalb der unterstützten MP3-Taggrenzen.");
  return value;
}
function validateEntry(id, entry) {
  if (!exact(entry, ENTRY_KEYS) || ![entry.title, entry.artist].every(value => typeof value === "string" && value.trim().length > 0 && value.length <= 4096)
    || !["musicLibrary", "autoDj", "musicLibraryAndAutoDj", "unassigned"].includes(entry.storageLocation)
    || typeof entry.downloadFileName !== "string" || entry.downloadFileName.length > 1024
    || typeof entry.audioMetadata !== "string") throw fail(400, "invalid_music", "Die Musikfassung ist ungültig.");
  const emptyDownload = entry.downloadObject === "" && entry.downloadSha256 === "" && entry.downloadFileName === "" && entry.downloadSize === 0;
  if (!emptyDownload && !(hash(entry.downloadSha256) && entry.downloadSha256 === entry.downloadSha256.toLowerCase()
    && ["musikredaktion_downloads/" + id, "musikredaktion_downloads/" + id + "/" + entry.downloadSha256].includes(entry.downloadObject)
    && entry.downloadFileName.length > 0 && Number.isSafeInteger(entry.downloadSize) && entry.downloadSize > 0 && entry.downloadSize <= 5368709120))
    throw fail(400, "invalid_music", "Die Audiodatei hat keine gültige Katalogzuordnung.");
  return parseMetadata(entry.audioMetadata);
}
function validateAudioState(value) {
  if (!exact(value, ["audioSha256", "gainRevision"]) || !hash(value.audioSha256) || value.audioSha256 !== value.audioSha256.toLowerCase()
    || !Number.isSafeInteger(value.gainRevision) || value.gainRevision < 0 || value.gainRevision > 2147483647)
    throw fail(400, "invalid_music", "Der minimale Audiobearbeitungsstand ist ungültig.");
}
function storedEntry(value) {
  return Object.fromEntries(ENTRY_KEYS.map(key => [key, value[key] ?? (key === "downloadSize" ? 0 : "")]));
}
function tagState(metadata) {
  if (!metadata) return null;
  const value = structuredClone(metadata);
  // Diese Werte beschreiben die Audiospur beziehungsweise die daraus erzeugte Dateifassung.
  for (const key of ["AudioHash", "FileHash", "FileSize"]) delete value[key];
  if (value.Processing) {
    for (const key of ["Hash", "Seconds", "SampleRate", "Channels", "GainRevision"]) delete value.Processing[key];
    if (value.Processing.Classification) delete value.Processing.Classification.Hash;
  }
  // Auch noch unbekannte Ramp-/Tagfelder bleiben Teil der geschützten Metadaten.
  return value;
}
function changes(before, after, sharedAudioState) {
  const oldMetadata = parseMetadata(before.audioMetadata), nextMetadata = parseMetadata(after.audioMetadata);
  const audio = AUDIO_KEYS.some(key => before[key] !== after[key])
    || oldMetadata && nextMetadata && oldMetadata.AudioHash.toLowerCase() !== nextMetadata.AudioHash.toLowerCase()
    || Boolean(oldMetadata) !== Boolean(nextMetadata);
  const metadata = METADATA_KEYS.some(key => before[key] !== after[key]) || !isDeepStrictEqual(tagState(oldMetadata), tagState(nextMetadata))
    || !audio && (oldMetadata?.FileHash !== nextMetadata?.FileHash || oldMetadata?.FileSize !== nextMetadata?.FileSize);
  // Ohne Audiospurwechsel dürfen Dauer, Kanalzahl und Gainstand nicht als Tagänderung eingeschleust werden.
  const audioState = value => value?.Processing && Object.fromEntries(["Seconds", "SampleRate", "Channels", "GainRevision"].map(key => [key, value.Processing[key]]));
  const knownGain = sharedAudioState?.downloadSha256 === before.downloadSha256
    && sharedAudioState.audioSha256 === oldMetadata?.AudioHash?.toLowerCase() ? sharedAudioState.gainRevision : 0;
  const initialProcessing = !audio && !oldMetadata?.Processing && nextMetadata?.Processing
    && (nextMetadata.Processing.GainRevision === 0 || nextMetadata.Processing.GainRevision === knownGain);
  return { audio: Boolean(audio || !initialProcessing && !isDeepStrictEqual(audioState(oldMetadata), audioState(nextMetadata))), metadata };
}
function versionMatches(timestamp, expected) {
  if (typeof expected !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(expected)) return false;
  const fraction = /\.(\d+)Z$/.exec(expected)?.[1] || "";
  const seconds = Date.parse(expected.replace(/\.\d+Z$/, "Z")) / 1000;
  return Number.isSafeInteger(seconds) && timestamp?.seconds === seconds && timestamp.nanoseconds === Number(fraction.padEnd(9, "0"));
}
module.exports = { exact, fail, validateEntry, validateAudioState, storedEntry, changes, versionMatches, parseMetadata, tagState };
