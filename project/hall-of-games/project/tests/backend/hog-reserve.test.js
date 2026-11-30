const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogReserve.js'), 'utf8');
function setup() {
  const numbers = { 'hog:season:jackpot-cents': 1000 }, objects = {}, storage = { getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; }, getObject: (key, fallback) => key in objects ? objects[key] : fallback, setObject: (key, value) => { objects[key] = value; } };
  const context = { HOG: { core: {} }, KnuddelsServer: { getPersistence: () => storage } };
  vm.runInNewContext(source, context, { filename: 'HogReserve.js' });
  return { reserve: context.HOG.core.createHogReserve(storage, '30807197', () => 1234), numbers, objects, owner: { getUserId: () => 30807197 }, moderator: { getUserId: () => 7, isChannelModerator: () => true } };
}

test('ordnet Saisonüberträge ausschließlich für Polaroid einer Funktionsreserve zu', () => {
  const value = setup();
  assert.match(value.reserve.deposit(value.moderator, 200, 'Event').error, /ausschließlich für Polaroid/); assert.deepEqual(JSON.parse(JSON.stringify(value.reserve.status())), { seasonCarryCents: 1000, functionCents: 0, ledger: [] });
  assert.match(value.reserve.deposit(value.owner, 250, 'Eventbudget').message, /Funktionsreserve/); assert.deepEqual(JSON.parse(JSON.stringify(value.reserve.status())), { seasonCarryCents: 750, functionCents: 250, ledger: [{ action: 'eingelagert', cents: 250, note: 'Eventbudget', at: 1234 }] });
  assert.match(value.reserve.restore(value.owner, 100, 'wieder Saison').message, /nächste Saison/); assert.equal(value.reserve.status().seasonCarryCents, 850); assert.equal(value.reserve.status().functionCents, 150);
  assert.match(value.reserve.spend(value.owner, 100, 'Notfall').message, /verbucht/); assert.equal(value.reserve.status().functionCents, 50);
  assert.match(value.reserve.spend(value.owner, 200, 'zu viel').error, /reicht/);
});
