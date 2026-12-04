"use strict";
// Prüft die führenden Firestore-Regeln aus project/android-radio/firebase im lokalen Emulator (JDK ab 21).
const path = require("node:path");
const test = require("node:test");
const { area, run, testTools } = require("../../hilfen/voraussetzungen.cjs");

test("Die führenden Firestore-Regeln erlauben dem Studio genau seine Profil-, Musik- und Wunschzugriffe", () => {
  testTools();
  run("pwsh", ["-NoProfile", "-File", path.join(area, "scripts", "test-firestore-rules.ps1")], "Die Firestore-Regelprüfung");
});
