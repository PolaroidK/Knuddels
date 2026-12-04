"use strict";

// Prüfung der weiterhin zulässigen Knuddels-V1-Felder studioWishControl und studioWishResults.
// Die frühere Wunschregie über liveStudioWishCommands ist entfallen; die Felder bewirken keine Speicherung.
const { normalizeNick } = require("./dj-knuddels-links");
const SESSION = /^[A-Za-z0-9_-]{16,128}$/;
const exact = (value, fields) => value && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
const failure = (status, code) => Object.assign(new Error(code), { status, code });

function parseControl(payload) {
  if (payload.studioWishControl === undefined && payload.studioWishResults === undefined) return undefined;
  const control = payload.studioWishControl;
  if (control !== null) {
    if (!exact(control, ["version", "nick", "sessionId"]) || control.version !== 1 || !SESSION.test(control.sessionId))
      throw failure(400, "invalid_studio_control");
    try {
      const nick = normalizeNick(control.nick).normalizedNick;
      if (payload.station?.onAir === true && nick !== normalizeNick(payload.station.moderatorNick).normalizedNick)
        throw failure(400, "invalid_studio_control");
    } catch { throw failure(400, "invalid_studio_control"); }
  }
  const results = payload.studioWishResults ?? [];
  if (!Array.isArray(results) || results.length > 1 || results.some(result =>
    !exact(result, ["commandId", "sessionId", "state", "reason"])
      || !/^[a-f0-9]{64}$/.test(result.commandId) || !SESSION.test(result.sessionId)
      || !["applied", "rejected"].includes(result.state)
      || (result.state === "applied" ? result.reason !== null
        : !["stale_wish", "not_allowed", "not_found", "moderation_changed", "storage_failed"].includes(result.reason))))
    throw failure(400, "invalid_studio_result");
  return { control, results };
}

module.exports = { parseControl };
