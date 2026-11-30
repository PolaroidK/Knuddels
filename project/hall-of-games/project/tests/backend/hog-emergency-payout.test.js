const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogEmergencyPayout.js'), 'utf8');
function setup() {
  const objects = {}, messages = [], target = { getUserId: () => 99 }, owner = { getUserId: () => 30807197 }, outsider = { getUserId: () => 7 }, storage = { getObject: (key, fallback) => key in objects ? objects[key] : fallback, setObject: (key, value) => { objects[key] = value; } }, access = { exists: (nick) => nick === 'Mia Muster', getUserId: () => 99, mayAccess: () => true, getUserById: () => target }, bot = { sendPrivateMessage: (text, users) => messages.push({ text, users }) }, context = { HOG: { core: {} }, KnuddelsServer: { getPersistence: () => storage, getUserAccess: () => access, getDefaultBotUser: () => bot } }, calls = [], reserve = { status: () => ({ functionCents: 500 }), spend: (user, cents, note) => { calls.push({ user, cents, note }); return { message: 'verbucht' }; } }, pool = { pay: (user, cents, reason, success, failure) => { calls.push({ user, cents, reason, success, failure }); return true; } };
  vm.runInNewContext(source, context, { filename: 'HogEmergencyPayout.js' });
  return { payout: context.HOG.core.createEmergencyPayout(pool, reserve, storage, '30807197', () => 1234), owner, outsider, target, calls, messages, objects };
}

test('Notfallauszahlung ist nur für Polaroid verfügbar und wird erst nach Erfolg aus der Reserve gebucht', () => {
  const value = setup();
  assert.equal(value.payout.command(value.outsider, 'Mia Muster 2,50'), false); assert.equal(value.calls.length, 0); assert.equal(value.messages.length, 0);
  assert.equal(value.payout.command(value.owner, 'Mia Muster 2,50'), true); assert.equal(value.calls[0].cents, 250); assert.equal(value.calls[0].reason, 'Hall of Games – Notfallauszahlung');
  value.calls[0].success();
  assert.deepEqual(value.calls[1], { user: value.owner, cents: 250, note: 'Notfallauszahlung an Mia Muster' }); assert.equal(value.objects['hog:emergency-payout:ledger'][0].status, 'paid'); assert.match(value.messages[0].text, /bestätigt/);
});

test('Notfallauszahlung startet ohne ausreichende Funktionsreserve nicht', () => {
  const value = setup();
  assert.equal(value.payout.command(value.owner, 'Mia Muster 6'), false); assert.equal(value.calls.length, 0); assert.match(value.messages[0].text, /Funktionsreserve/);
});

test('ein Transferfehler belässt die Funktionsreserve unverändert und wird protokolliert', () => {
  const value = setup();
  assert.equal(value.payout.command(value.owner, 'Mia Muster 2'), true);
  value.calls[0].failure('Tageslimit');
  assert.equal(value.calls.length, 1); assert.equal(value.objects['hog:emergency-payout:ledger'][0].status, 'failed'); assert.match(value.messages[0].text, /fehlgeschlagen/);
});
