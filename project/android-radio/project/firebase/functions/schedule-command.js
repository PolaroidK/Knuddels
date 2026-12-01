"use strict";

// Reine Prüfung und Normalisierung von Sendeplanaufträgen. Keine Datenbank- oder Netzwerkzugriffe.
const SCHEDULE_COMMAND_ID = /^[a-zA-Z0-9_-]{16,80}$/;
const SCHEDULE_ENTRY_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const HOUR_TIME = /^(?:[01]\d|2[0-3]):00$/;

function validScheduleWeek(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value &&
    (date.getUTCDay() + 6) % 7 === 0;
}

function mondayOfDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function cleanScheduleCommand(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      typeof data.commandId !== "string" || !SCHEDULE_COMMAND_ID.test(data.commandId) ||
      !validScheduleWeek(data.week) || !Number.isInteger(data.expectedRevision) || data.expectedRevision < 0 ||
      !["save", "delete"].includes(data.operation)) return null;
  if (data.operation === "delete") {
    if (typeof data.id !== "string" || !SCHEDULE_ENTRY_ID.test(data.id)) return null;
    return { commandId: data.commandId, operation: "delete", week: data.week,
      expectedRevision: data.expectedRevision, id: data.id };
  }
  const entry = data.entry;
  if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
      !mondayOfDate(entry.date) ||
      !["live", "autodj"].includes(entry.kind) || !["fixed", "openEnd", "allDay"].includes(entry.timing) ||
      typeof entry.topic !== "string" || entry.topic.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(entry.topic) ||
      (data.id !== undefined && (typeof data.id !== "string" || !SCHEDULE_ENTRY_ID.test(data.id))) ||
      (entry.nick !== undefined && (typeof entry.nick !== "string" || entry.nick.trim().length > 50 || /[\u0000-\u001f\u007f]/.test(entry.nick))) ||
      !HOUR_TIME.test(entry.start || "") ||
      (entry.timing === "fixed" && !HOUR_TIME.test(entry.end || "")) ||
      (entry.timing !== "fixed" && entry.end !== "")) return null;
  return { commandId: data.commandId, operation: "save", week: data.week,
    expectedRevision: data.expectedRevision, id: data.id || null,
    entry: { date: entry.date, kind: entry.kind, timing: entry.timing, start: entry.start,
      end: entry.timing === "fixed" ? entry.end : "", nick: String(entry.nick?.trim() || (entry.kind === 'autodj' ? 'MischWerk am Pult' : '')).trim(), topic: entry.topic.trim() } };
}

module.exports = { SCHEDULE_COMMAND_ID, mondayOfDate, cleanScheduleCommand };
