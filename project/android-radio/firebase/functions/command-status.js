"use strict";

// Gemeinsame Ergebnisbildung; fachliche Rechte und Belegsuche bleiben beim Aufrufer.
function commandStatus(saved) {
  if (saved.state === "retrying") return { state: "pending", resultRevision: saved.resultRevision ?? null,
    resultMessage: saved.resultMessage || "Ein einmaliger Neuversuch läuft." };
  return { state: saved.state, resultRevision: Number.isInteger(saved.resultRevision) ? saved.resultRevision : null,
    resultMessage: typeof saved.resultMessage === "string" ? saved.resultMessage : null };
}
function attemptStatus(attempts) {
  const rejected = attempts.find(item => item.state === "rejected");
  const superseded = attempts.find(item => item.state === "superseded");
  const state = rejected ? "rejected" : superseded ? "superseded"
    : attempts.length > 0 && attempts.every(item => item.state === "applied") ? "applied" : "pending";
  const message = rejected?.resultMessage || superseded?.resultMessage ||
    attempts.find(item => item.state === "retrying")?.resultMessage || null;
  return { state, resultRevision: rejected?.resultRevision ?? attempts.at(-1)?.resultRevision ?? null, resultMessage: message };
}
module.exports = { commandStatus, attemptStatus };
