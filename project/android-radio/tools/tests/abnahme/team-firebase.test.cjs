'use strict';
// Teamprofile gegen eigene Auth-, Firestore-, Functions- und Storage-Emulatoren im Browser, mit Neustart über den
// Emulator-Export (Werkzeug team-firebase.cjs, Projekt demo-radio-mischwerk-team).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runOwnEmulators } = require('../hilfen/eigene-emulatoren.cjs');

test('Teamprofil, Foto und Konten bleiben nach Speichern und Emulator-Neustart erhalten', { timeout: 900_000 }, () => {
  const result = runOwnEmulators('team-firebase.cjs', ['test']);
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, 'Die Teamprüfung gegen die eigenen Emulatoren ist fehlgeschlagen.');
});
