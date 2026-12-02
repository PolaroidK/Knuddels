const { removePath } = require('../runtime/removePath');
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { AppRunner } = require('../runtime/appRunner');

function fixture(options = {}) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-runtime-features-'));
    const events = [];
    const handler = Object.fromEntries(['onLog', 'onPublicMessage', 'onPrivateMessage', 'onPostMessage', 'onAppContentShow', 'onAppContentReplace',
        'onAppContentRemove', 'onAppContentSettings', 'onSessionEvent', 'onNicklistIconUpdate', 'onPurchaseRequested', 'onCacheInvalidated', 'onAppRestarted']
        .map(type => [type, (...args) => events.push({ type, args })]));
    const runner = new AppRunner(directory, { appName: 'Laufzeitprobe', appleDeveloperId: 'TEST123456', ...options.config },
        { persistenceRoot: path.join(directory, 'data'), ...options.runtime });
    runner.setEventHandler(handler);
    if (options.source) { fs.writeFileSync(path.join(directory, 'main.js'), options.source); runner.start(); }
    else { runner.vmContext = runner._buildContext(); runner.appInstance = {}; }
    return { directory, runner, events, context: runner.vmContext,
        join(nick, gender = 'Male', age = 25) { runner.userJoin(nick, gender, age, {}, 'Browser'); return runner.onlineUsers.get(nick); },
        cleanup() {
            runner.cluster.shutdownAll();
            assert(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep));
            removePath(directory, { recursive: true, force: true });
        } };
}

module.exports = { fixture };
