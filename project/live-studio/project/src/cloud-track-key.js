"use strict";

const { createUserError } = require("./user-errors");

const { createHash } = require("node:crypto");

function createCloudTrackKey(kind, relativePath, fileSize, metadata) {
  if (!['music', 'jingle'].includes(kind) || typeof relativePath !== "string"
    || !Number.isSafeInteger(fileSize) || fileSize < 0 || !metadata || typeof metadata !== "object")
    throw createUserError("Der Cloud-Titelabgleich konnte nicht erstellt werden.");
  const normalizedPath = relativePath.replace(/\\/g, "/").toLocaleLowerCase("de-DE");
  const fields = [metadata.title, metadata.artist, metadata.album, metadata.genre]
    .map((value) => typeof value === "string" ? value.trim().toLocaleLowerCase("de-DE") : "");
  const durationMs = Number.isFinite(metadata.duration) ? Math.round(metadata.duration * 1000) : "";
  return createHash("sha256")
    .update(JSON.stringify([kind, normalizedPath, fileSize, ...fields, durationMs]), "utf8")
    .digest("hex");
}

module.exports = { createCloudTrackKey };
