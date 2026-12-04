// Stufe 1: Arbeitsbestand und Auslieferung halten Dateiliste, Syntax und die Knuddels-Grenze von 9.500 Zeichen ein.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { checkBackend } = require('../../tools/build/backend.cjs');
const { checkRuntime } = require('../../tools/checks/lengths.cjs');
const { createDelivery } = require('../../tools/build/prepare-upload.cjs');
const { readUpdatePlan } = require('../../tools/lib/update-plan.cjs');

test('Servermodule sind aktuell und app/ enthält genau die Laufzeitdateien unter 9.500 Zeichen', () => {
  checkBackend();
  assert.ok(checkRuntime(path.resolve(__dirname, '../../app')).length > 0);
});

test('Auslieferungsbündel bleiben unter 9.500 Zeichen und tragen einen vollständigen Dateiplan', () => {
  const delivery = createDelivery();
  for (const [file, bytes] of delivery) if (!/\.(png|mp3|woff2)$/.test(file)) assert.ok(bytes.toString('utf8').length < 9500, file);
  const plan = readUpdatePlan(delivery.get('server/app.js').toString('utf8'));
  const planned = Object.entries(plan.directories).flatMap(([dir, names]) => names.map(name => (dir ? dir + '/' : '') + name));
  assert.deepEqual(planned.sort(), [...delivery.keys()].sort());
});
