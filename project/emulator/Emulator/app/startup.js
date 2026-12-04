const path = require('path');
const { getDesktopDataRoot } = require('../runtime/desktopDataLocation');

function safeAppId(alias) {
    return String(alias || 'app').toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'app';
}

function getStartupPlan(appEntry, localAppData) {
    if (!appEntry || !appEntry.alias || !appEntry.port) throw new Error('Für den Desktop-Start fehlen Alias oder Port der App.');
    const root = getDesktopDataRoot(localAppData);
    const appId = safeAppId(appEntry.alias);
    return Object.freeze({
        alias: appEntry.alias,
        port: appEntry.port,
        profilePath: path.join(root, 'profil-' + appId),
        runtimeDataPath: path.join(root, 'app-data'),
        userDataPath: root,
        partition: 'persist:profil-' + appId,
        singleInstanceKey: 'knuddels-emulator-desktop'
    });
}

module.exports = { getStartupPlan, safeAppId };
