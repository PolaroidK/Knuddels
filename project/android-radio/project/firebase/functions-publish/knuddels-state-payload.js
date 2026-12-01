// Reine Prüfung des signierten Knuddels-Status (Vertrag V1): Entpacken und
// Validieren der Nutzlast ohne Datenbankzugriffe oder sonstige Nebenwirkungen.
const { MAX_PAYLOAD_LENGTH } = require("./request-auth");

const SUBMISSION_ID_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;
const MODERATOR_COMMAND_ID = /^[a-zA-Z0-9_-]{16,80}$/;
const WISH_STATES = new Set(["pending", "received", "queued", "preparing", "playing", "done", "discarded"]);
const ACTIVE_WISH_STATES = new Set(["pending", "received", "queued", "preparing", "playing"]);

function validSubmissionId(value) {
  return typeof value === "string" && SUBMISSION_ID_PATTERN.test(value);
}

function validTicker(value) {
  return value === null || (value && typeof value === "object" && !Array.isArray(value) &&
    typeof value.enabled === "boolean" && typeof value.text === "string" && value.text.length <= 300 &&
    [32, 48, 72].includes(value.speed) && ["left", "right"].includes(value.direction));
}

function validStation(data) {
  return data && typeof data === "object" &&
    typeof data.wishboxOpen === "boolean" &&
    typeof data.onAir === "boolean" &&
    Number.isFinite(data.updatedAt) && data.updatedAt > 0 &&
    (data.moderatorNick === null || typeof data.moderatorNick === "string") &&
    (data.topic === null || typeof data.topic === "string");
}

function validIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validScheduleRevision(item) {
  if (!item || typeof item !== "object" || Array.isArray(item) || !validIsoDate(item.week) ||
      !Number.isInteger(item.revision) || item.revision < 0) return false;
  const date = new Date(`${item.week}T00:00:00.000Z`);
  return (date.getUTCDay() + 6) % 7 === 0;
}

function validModeratorResult(item) {
  return item && typeof item === "object" && !Array.isArray(item) &&
    typeof item.commandId === "string" && MODERATOR_COMMAND_ID.test(item.commandId) &&
    ["applied", "rejected"].includes(item.state) &&
    (item.revision === null || (Number.isInteger(item.revision) && item.revision >= 0));
}

// Ungültige optionale Listen werden wie bisher still als leer behandelt.
function optionalArray(payload, key, validator, max) {
  const value = payload?.[key];
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > max) return [];
  return value.filter(validator);
}

// Ältere Publisher senden den Status direkt, neuere als JSON-Zeichenkette in payload.
function unwrapKnuddelsState(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  if (!Object.prototype.hasOwnProperty.call(body, "payload")) return body;
  if (typeof body.payload !== "string" || body.payload.length > MAX_PAYLOAD_LENGTH) return null;
  try {
    const payload = JSON.parse(body.payload);
    return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : null;
  } catch {
    return null;
  }
}

module.exports = {
  WISH_STATES, ACTIVE_WISH_STATES, validSubmissionId, validTicker, validStation,
  validScheduleRevision, validModeratorResult, optionalArray, unwrapKnuddelsState,
};
