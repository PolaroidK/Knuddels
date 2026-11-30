const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogSeasonDonation.js'), 'utf8');
function setup() {
  const numbers = {}, strings = {}, publicMessages = [], callbacks = [], user = { getUserId: () => 7, getNick: () => 'Alex', getProfileLink: (text) => '[profile=' + text + ']' };
  const storage = { getNumber: (key, fallback) => key in numbers ? numbers[key] : fallback, setNumber: (key, value) => { numbers[key] = value; }, getString: (key, fallback) => key in strings ? strings[key] : fallback, setString: (key, value) => { strings[key] = value; } };
  const context = { HOG: { core: {} }, KnuddelsServer: { getPersistence: () => storage, getDefaultBotUser: () => ({ sendPublicMessage: (text) => publicMessages.push(text) }) } }; vm.runInNewContext(source, context, { filename: 'HogSeasonDonation.js' });
  const pool = { availableFor: () => 1000, collect: (entry, cents, reason, success, failure) => { callbacks.push({ cents, reason, success, failure }); return true; } };
  return { donation: context.HOG.core.createSeasonDonation(storage, pool, () => 1234), user, callbacks, publicMessages, numbers };
}

test('schreibt bestätigte Spenden einmalig in den nächsten Topf und dankt abgestuft öffentlich', () => {
  const value = setup();
  assert.equal(value.donation.donate(value.user, 500).pending, true); assert.match(value.callbacks[0].reason, /nächste Saison/); assert.match(value.donation.donate(value.user, 500).error, /gerade verarbeitet/);
  value.callbacks[0].success(); assert.equal(value.donation.status(value.user).potCents, 500); assert.equal(value.donation.status(value.user).history[0].nick, 'Alex'); assert.match(value.publicMessages[0], /\[profile=Alex\].*5,00 Knuddel/);
});

test('speichert vier unterscheidbare Würdigungen und nimmt für große Beiträge die passende Stufe', () => {
  const value = setup(), templates = value.donation.templates().map((entry) => ({ key: entry.key, text: entry.text.replace('Danke für deinen Beitrag!', 'Danke, du machst den Unterschied!') }));
  assert.equal(value.donation.templates().map((entry) => entry.minimumCents).join(','), '100,1000,5000,10000');
  assert.equal(value.donation.saveTemplates(templates).error, undefined);
  value.donation.donate(value.user, 10000); value.callbacks[0].success();
  assert.match(value.publicMessages[0], /Riesigen Dank/);
  assert.match(value.donation.saveTemplates(templates.slice(0, 3)).error, /vier Stufen/);
});

test('zählt nur bestätigte Spenden und entfernt fehlgeschlagene Buchungen', () => {
  const value = setup();
  assert.match(value.donation.donate(value.user, 99).error, /mindestens 1/); value.donation.donate(value.user, 100); value.callbacks[0].failure('Limit'); assert.equal(value.donation.status(value.user).pending, false); assert.equal(value.donation.status(value.user).potCents, 0); assert.equal(value.publicMessages.length, 0);
});
