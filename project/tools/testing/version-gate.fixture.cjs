'use strict';
// Minimale UserApp mit Versionstor für die Prüfung des gemeinsamen Versionstor-Vertrags.
// ignoreVersion erzeugt absichtlich ein fehlerhaftes Tor, das gleiche Versionen durchlässt.
const fs = require('node:fs');
const path = require('node:path');

function writeVersionGateApp(directory, { ignoreVersion = false } = {}) {
  fs.mkdirSync(path.join(directory, 'server'), { recursive: true });
  const versionCheck = ignoreVersion ? '' : 'release.version === Mini.version ||';
  fs.writeFileSync(path.join(directory, 'main.js'), `var Mini = { version: '1.0', buildNumber: 1 };
var MiniReleaseProbe = null;
var requested = false;
var App = { chatCommands: { update: function (user) {
  if (!user.isAppManager() || requested) return;
  var release = null;
  MiniReleaseProbe = function (value) { release = value; };
  try { KnuddelsServer.execute('server/release.js'); } finally { MiniReleaseProbe = null; }
  if (!release || ${versionCheck} !(release.buildNumber > Mini.buildNumber)) return;
  var present = KnuddelsServer.listFiles('server');
  for (var i = 0; i < release.files.length; i++) {
    if (present.indexOf(release.files[i]) < 0) { KnuddelsServer.getDefaultLogger().error('Unvollständiges Updatepaket'); return; }
  }
  var root = KnuddelsServer.getAppAccess().getOwnInstance().getRootInstance();
  root.updateAppFiles(); root.invalidateClientCache(); requested = true; root.updateApp();
} } };
`);
  fs.writeFileSync(path.join(directory, 'server', 'release.js'),
    'if (typeof MiniReleaseProbe === "function") { MiniReleaseProbe({"version":"1.0","buildNumber":1,"files":["release.js","fach.js"]}); }\n');
  fs.writeFileSync(path.join(directory, 'server', 'fach.js'), '// Fachmodul\n');
}

const adapter = {
  appName: 'Versionstor-Probe',
  descriptors: ['server/release.js'],
  probe: 'MiniReleaseProbe',
  runningVersion: 'Mini.version',
  runningBuild: 'Mini.buildNumber',
  requiredFile: 'server/fach.js',
  partialUploadError: /Unvollständiges Updatepaket/,
};

module.exports = { writeVersionGateApp, adapter };
