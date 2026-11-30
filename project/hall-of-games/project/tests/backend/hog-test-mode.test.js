const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.resolve(__dirname, '..', '..', 'src', 'backend', 'core', 'HogTestMode.js');
function setup() {
  const values = {}, deleted = { objects: [], numbers: [], messages: [] }, users = {}, context = {
    HOG: { core: {} },
    KnuddelsServer: { getPersistence: () => ({ getString: (key, fallback) => values[key] || fallback, setString: (key, value) => { values[key] = value; } }), getDefaultBotUser: () => ({ sendPrivateMessage: (message, users) => deleted.messages.push({ message, users }) }), getUser: (id) => users[id] },
    UserPersistenceObjects: { deleteAll: (key) => deleted.objects.push(key) },
    UserPersistenceNumbers: { deleteAll: (key) => deleted.numbers.push(key) }
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: 'HogTestMode.js' });
  return { values, deleted, users, mode: context.HOG.core.createHogTestMode() };
}

test('schaltet den Testmodus ausschließlich für MCMs mit AppManager-Recht um', () => {
  const { mode, deleted } = setup(), moderator = { isChannelModerator: () => true, isAppManager: () => true }, guest = { isChannelModerator: () => false, isAppManager: () => false }, mcm = { isChannelModerator: () => true, isAppManager: () => false };
  assert.equal(mode.isEnabled(), false);
  assert.equal(mode.setFor(guest, 'on'), null); assert.equal(mode.setFor(mcm, 'on'), null); assert.equal(mode.isEnabled(), false);
  assert.equal(mode.setFor(moderator, 'on'), true); assert.equal(mode.isEnabled(), true);
  assert.equal(mode.setFor(moderator, 'off'), false); assert.equal(mode.isEnabled(), false);
  assert.equal(mode.setFor(moderator, ''), null);
  assert.match(deleted.messages[0].message, /zugleich Channelmoderator und AppManager/); assert.match(deleted.messages[1].message, /zugleich Channelmoderator und AppManager/); assert.match(deleted.messages[2].message, /Solo- und Computerpartien/); assert.match(deleted.messages[3].message, /wieder regulär/); assert.match(deleted.messages[4].message, /Syntax/);
  assert.ok(deleted.messages.every((entry) => entry.users.length === 1));
});

test('nimmt nur privilegierte Solo- und Computerpartien aus der Wertung und warnt beim Start', () => {
  const { mode, users, deleted } = setup(), privileged = { getUserId: () => 1, isChannelModerator: () => true, isAppManager: () => true }, player = { getUserId: () => 2, isChannelModerator: () => false, isAppManager: () => false };
  users[1] = privileged; users[2] = player; mode.set(privileged, true);
  assert.equal(mode.excludes({ solo: true, players: [{ id: 1 }] }), true);
  assert.equal(mode.excludes({ players: [{ id: 1 }, { id: 'computer', computer: true }] }), true);
  assert.equal(mode.excludes({ players: [{ id: 1 }, { id: 2 }] }), false);
  assert.equal(mode.excludes({ solo: true, players: [{ id: 2 }] }), false);
  assert.equal(mode.warnFor(privileged), true); assert.equal(mode.warnFor(player), false);
  assert.match(deleted.messages.at(-1).message, /Testmodus.*Solo-\/Computerpartie.*nicht gewertet/);
});

test('verändert beim Laden des Testmodus keine historischen Statistiken oder Ranglisten', () => {
  const { mode, deleted } = setup();
  assert.equal(typeof mode.clearLegacyResults, 'undefined');
  assert.deepEqual(deleted.objects, []); assert.deepEqual(deleted.numbers, []);
});
