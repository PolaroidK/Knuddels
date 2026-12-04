"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { analysisIsValid } = require("./audio-analysis");

const { validateRamp } = require("./ramp-contract");
function rampIsValid(value) {
  try {
    validateRamp(value);
    return true;
  } catch {
    return false;
  }
}
const CACHE_VERSION = 1;

function cacheKey(filePath) {
  return path.resolve(filePath).toLowerCase();
}

function metadataIsValid(metadata) {
  return (
    metadata &&
    typeof metadata.title === "string" &&
    typeof metadata.artist === "string" &&
    typeof metadata.album === "string" &&
    typeof metadata.genre === "string" &&
    (!Object.hasOwn(metadata, "genres") || (Array.isArray(metadata.genres) && metadata.genres.every(value => typeof value === "string"))) &&
    (!Object.hasOwn(metadata, "ramp") ||
      metadata.ramp === null ||
      rampIsValid(metadata.ramp)) &&
    (!Object.hasOwn(metadata, "rampIssue") ||
      [null, "invalid", "conflict", "audio-changed"].includes(
        metadata.rampIssue,
      )) &&
    (metadata.duration === null || Number.isFinite(metadata.duration)) &&
    (!Object.hasOwn(metadata, "year") ||
      metadata.year === null ||
      Number.isInteger(metadata.year)) &&
    (!Object.hasOwn(metadata, "audioAnalysis") ||
      metadata.audioAnalysis === null ||
      analysisIsValid(metadata.audioAnalysis, true))
  );
}

function canReuse(entry, stats) {
  return (
    Boolean(entry) &&
    entry.size === stats.size &&
    entry.mtimeMs === stats.mtimeMs &&
    entry.ctimeMs === stats.ctimeMs &&
    metadataIsValid(entry.metadata)
  );
}

async function readCache(cachePath) {
  try {
    const cache = JSON.parse(await fs.readFile(cachePath, "utf8"));
    if (
      cache?.version !== CACHE_VERSION ||
      !cache.entries ||
      typeof cache.entries !== "object" ||
      Array.isArray(cache.entries)
    )
      return {};
    return cache.entries;
  } catch {
    return {};
  }
}

async function writeCache(cachePath, entries) {
  const temporaryPath = cachePath + "." + randomUUID() + ".tmp";
  try {
    await fs.mkdir(path.dirname(cachePath), { recursive: true });
    await fs.writeFile(
      temporaryPath,
      JSON.stringify({ version: CACHE_VERSION, entries }),
      {
        encoding: "utf8",
        mode: 0o600,
      },
    );
    await fs.rename(temporaryPath, cachePath);
    return true;
  } catch {
    await fs.rm(temporaryPath, { force: true }).catch(() => {});
    return false;
  }
}

module.exports = { cacheKey, canReuse, readCache, writeCache };
