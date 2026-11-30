const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogLeaderboardPlayerLookup.js');

test('löst bekannte und für die App zugreifbare Spieler für die Bestenliste auf', () => {
  const player = { getNick: () => 'Bea' }, context = { HOG: { core: {} } };
  vm.runInNewContext(fs.readFileSync(source, 'utf8'), context, { filename: 'HogLeaderboardPlayerLookup.js' });
  const lookup = context.HOG.core.createLeaderboardPlayerLookup({ exists: (nick) => nick === 'bea', getUserId: () => 2, mayAccess: (id) => id === 2, getUserById: () => player });
  assert.equal(lookup.find(' bea ').user, player); assert.equal(lookup.find(' bea ').nick, 'Bea'); assert.match(lookup.find('Alex').error, /nicht bekannt/);
});

test('gibt keine Statistik frei, wenn der Spieler für die App nicht zugreifbar ist', () => {
  const context = { HOG: { core: {} } };
  vm.runInNewContext(fs.readFileSync(source, 'utf8'), context, { filename: 'HogLeaderboardPlayerLookup.js' });
  const lookup = context.HOG.core.createLeaderboardPlayerLookup({ exists: () => true, getUserId: () => 7, mayAccess: () => false, getUserById: () => null });
  assert.match(lookup.find('Nichtzugreifbar').error, /nicht verfügbar/);
});

test('löst auch serverweit bekannte Nicks mit korrekter Schreibweise auf', () => {
  const player = { getNick: () => 'fallbacknick' }, context = { HOG: { core: {} }, KnuddelsServer: { userExists: (nick) => nick === 'fallbacknick', getUserId: () => 31, canAccessUser: (id) => id === 31, getUser: () => player, getNickCorrectCase: () => 'FallbackNick' } };
  vm.runInNewContext(fs.readFileSync(source, 'utf8'), context, { filename: 'HogLeaderboardPlayerLookup.js' });
  const lookup = context.HOG.core.createLeaderboardPlayerLookup();
  assert.equal(lookup.find('fallbacknick').user, player); assert.equal(lookup.find('fallbacknick').nick, 'FallbackNick');
});
