"use strict";
// Vollständige Studio-Simulation: Szenarien aus tests/hilfen/studio/ in fester Reihenfolge, weil sie bewusst auf
// dem Zustand der vorherigen Schritte aufbauen.
const test = require("node:test");
const { node } = require("../../hilfen/voraussetzungen.cjs");

test("Sendung, Übergabe, Mixpilot, Einstellungen, Konto, Thema, Wunschbox und Jingles verhalten sich im echten Renderer vertragsgemäß", () => {
  node("studio-simulation.cjs", [], "Die Studio-Simulation");
});
