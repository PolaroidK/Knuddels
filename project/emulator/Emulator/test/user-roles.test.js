const { removePath } = require('../runtime/removePath');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { AppRunner } = require('../runtime/appRunner');

const appName = `user-roles-test-${process.pid}-${Date.now()}`;
const dataDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'emulator-user-roles-'));
const runner = new AppRunner(path.join(__dirname, 'fixture'), { appName }, { persistenceRoot: dataDir });

const cases = [
    { nick: 'Normal', roles: {}, moderator: false, appManager: false },
    { nick: 'Mcm', roles: { isChannelModerator: true }, moderator: true, appManager: false },
    { nick: 'Manager', roles: { isAppManager: true }, moderator: false, appManager: true },
    { nick: 'Both', roles: { isChannelModerator: true, isAppManager: true }, moderator: true, appManager: true }
];

try {
    for (const testCase of cases) {
        runner.userJoin(testCase.nick, 'Male', 25, testCase.roles, 'Browser');
        const user = runner.onlineUsers.get(testCase.nick);
        assert.strictEqual(user.isChannelModerator(), testCase.moderator, testCase.nick);
        assert.strictEqual(user.isAppManager(), testCase.appManager, testCase.nick);
    }

    // UserAccess is a separate API path used by UserApps. It must not create
    // a role-less replacement for an online user.
    const userAccess = runner._buildContext().KnuddelsServer.getUserAccess();
    for (const testCase of cases) {
        const user = runner.onlineUsers.get(testCase.nick);
        const accessedUser = userAccess.getUserById(user.getUserId());
        assert.strictEqual(accessedUser.isChannelModerator(), testCase.moderator, `${testCase.nick} by ID`);
        assert.strictEqual(accessedUser.isAppManager(), testCase.appManager, `${testCase.nick} by ID`);
    }

    const accessibleUsers = {};
    userAccess.eachAccessibleUser(function(user) {
        accessibleUsers[user.getNick()] = user;
    });
    for (const testCase of cases) {
        const user = accessibleUsers[testCase.nick];
        assert.strictEqual(user.isChannelModerator(), testCase.moderator, `${testCase.nick} enumerated`);
        assert.strictEqual(user.isAppManager(), testCase.appManager, `${testCase.nick} enumerated`);
    }

    // Existing integrations may still send the former boolean admin value.
    runner.userJoin('LegacyManager', 'Male', 25, true, 'Browser');
    const legacyUser = runner.onlineUsers.get('LegacyManager');
    assert.strictEqual(legacyUser.isAppManager(), true);
    assert.strictEqual(legacyUser.isChannelModerator(), false);
} finally {
    runner.cluster.shutdownAll();
    removePath(dataDir, { recursive: true, force: true });
}

console.log('User-role tests passed.');
