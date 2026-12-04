"use strict";
// Die Blende läuft in Electron mit der echten Audioengine; der Helfer startet sich selbst unter Electron.
const test = require("node:test");
const { audioEngine, node } = require("../../hilfen/voraussetzungen.cjs");

test("Native Übergänge behalten natürliche Kurven, Originalpegel und eine hörbare Wiederaufnahme", () => {
  audioEngine();
  node("native-blende.cjs", [], "Die native Blendenprüfung");
});
