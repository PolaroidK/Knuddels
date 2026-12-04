const { removePath } = require('../runtime/removePath');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { AppRunner } = require('../runtime/appRunner');

const appName = `age-verification-test-${process.pid}-${Date.now()}`;
const dataDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'emulator-age-verification-'));
const runner = new AppRunner(path.join(__dirname, 'fixture'), { appName }, { persistenceRoot: dataDir });

try {
    runner.userJoin('Unverified', 'Male', 25, false, 'Browser', false);
    assert.strictEqual(runner.onlineUsers.get('Unverified').isAgeVerified(), false);

    runner.userJoin('Verified', 'Female', 25, false, 'Browser', true);
    assert.strictEqual(runner.onlineUsers.get('Verified').isAgeVerified(), true);

    // Rejoining a persistent emulator user must refresh the status as well.
    runner.userJoin('Verified', 'Female', 25, false, 'Browser', false);
    assert.strictEqual(runner.onlineUsers.get('Verified').isAgeVerified(), false);
} finally {
    runner.cluster.shutdownAll();
    removePath(dataDir, { recursive: true, force: true });
}

console.log('Age-verification tests passed.');
