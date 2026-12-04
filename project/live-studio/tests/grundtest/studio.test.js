"use strict";
// Stufe 2: Das Studio startet mit echtem Renderer, isoliertem Profil und synthetischer IPC; Anmeldung,
// Oberfläche, Liveinfos und Kopfzeile sind bedienbar. Der vollständige Ablauf ist Funktionstest der Oberfläche.
const test = require("node:test");
const { node } = require("../hilfen/voraussetzungen.cjs");

test("Das Studio startet isoliert und zeigt eine bedienbare Oberfläche", () => {
  node("studio-simulation.cjs", ["--surface-only"], "Die Studio-Simulation");
});
