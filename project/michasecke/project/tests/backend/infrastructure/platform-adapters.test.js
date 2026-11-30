'use strict';

const assert = require('assert');
const load = require('../support/load-app-module');

const App = {
  _cleanText: (value, limit) => String(value || '').substring(0, limit)
};
const channel = { getChannelName: () => 'michasecke' };
load('server/infrastructure/running-channel-reader.js', App, {
  KnuddelsServer: {
    getAppAccess: () => ({ getOwnInstance: () => channel }),
    getChannel: () => ({ getChannelName: () => 'fallback' })
  }
});
load('server/infrastructure/persistence-payload-policy.js', App);
load('server/infrastructure/user-identity.js', App);

assert.strictEqual(App._getRunningChannelName(), 'michasecke');
assert.strictEqual(App._isPersistencePayloadWithinLimit({ text: 'x'.repeat(49980) }), true);
assert.strictEqual(App._isPersistencePayloadWithinLimit({ text: 'x'.repeat(50000) }), false);

const human = {
  getUserId: () => 42,
  getNick: () => 'TestUser',
  getUserType: () => 'Human',
  getProfileLink: () => '°>TestUser|/w TestUser<°'
};
assert.strictEqual(App._userId(human), '42');
assert.strictEqual(App._userNick(human), 'TestUser');
assert.strictEqual(App._userLabel(human), '°>TestUser|/w TestUser<°');
assert.strictEqual(App._plainUserLabel(human), 'TestUser');
assert.strictEqual(App._isHumanUser(human), true);
assert.strictEqual(App._isHumanUser({ getUserId: () => 1, getUserType: () => 'Bot' }), false);
