'use strict';
// Gemeinsame Hörercharts-Schnittstelle gegen eigene Auth-, Firestore- und Functions-Emulatoren im Browser
// (Werkzeug test-listener-charts-firebase.cjs, Projekt demo-radio-mischwerk-charts).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runOwnEmulators } = require('../hilfen/eigene-emulatoren.cjs');

test('Hörercharts werten Stimmen über die Functions aus und zeigen sie Besuchern und Redaktion', { timeout: 900_000 }, () => {
  const result = runOwnEmulators('test-listener-charts-firebase.cjs');
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, 'Die Chartprüfung gegen die eigenen Emulatoren ist fehlgeschlagen.');
});
