"use strict";
const { createUserError } = require("./user-errors");

// Zuständigkeit: Übergabeschritte der DJ-Übergabe im Hauptprozess (Kanal cloud:transition-dj-handover).
// Übersetzt den vom Renderer gemeldeten Zielstatus in genau einen Auftrag an die Sendeverantwortung
// (broadcast-control). Die Reihenfolge der Prüfungen und Aufträge entspricht dem Studio-Vertrag 2.
const HANDOVER_OPERATIONS = Object.freeze({
  accepted: "handoverAccept",
  outro: "handoverOutro",
  intro: "handoverTransfer",
  complete: "handoverComplete",
  cancelled: "handoverCancel",
  declined: "handoverCancel",
});

// control: Sendeverantwortung mit loadHandover, handover und confirmConnected.
// readTopic: liefert das vorbereitete Sendethema für die Annahme einer Übergabe.
async function transitionDjHandover(dependencies, input) {
  if (!input || typeof input !== "object")
    throw createUserError("Die DJ-Übergabe ist ungültig.");
  const { control, readTopic } = dependencies;
  const current = await control.loadHandover();
  if (current?.requestId !== input.requestId) throw createUserError("Die DJ-Übergabe ist nicht mehr aktuell.");
  if (current.status === input.status) return current;
  const operation = Object.hasOwn(HANDOVER_OPERATIONS, input.status) ? HANDOVER_OPERATIONS[input.status] : undefined;
  if (input.status === "ready") await control.confirmConnected();
  else if (input.status === "outro-complete") {
    if (current.status !== "outro-complete") throw createUserError("Das Ende der bisherigen Verbindung wurde noch nicht bestätigt.");
  } else if (operation) {
    if (!(input.status === "intro" && current.status === "intro")) {
      const topic = await readTopic();
      await control.handover(operation, { handoverId: input.requestId,
        ...(input.status === "accepted" ? { topic } : {}) });
    }
  } else throw createUserError("Dieser Übergabeschritt ist ungültig.");
  return control.loadHandover();
}

module.exports = { transitionDjHandover };
