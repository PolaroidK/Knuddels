// Stufe 1: gemeinsamer Versionstor-Vertrag am echten AppRunner auf einer Kopie des gebauten Stands.
// Voraussetzung: npm run build (der Test meldet einen fehlenden Stand ausdrücklich).
const fs = require('node:fs');
const path = require('node:path');
const { defineVersionGateTest } = require('../../../../tools/testing/version-gate.cjs');
const { areaPaths } = require('../../../../tools/testing/paths.cjs');

const dist = areaPaths('hall-of-games').distRoot;
const parts = fs.existsSync(path.join(dist, 'server/release-files'))
  ? fs.readdirSync(path.join(dist, 'server/release-files')).filter(name => /^part-\d+\.js$/.test(name)).map(name => 'server/release-files/' + name) : [];

defineVersionGateTest({
  area: 'hall-of-games',
  appName: 'HOG',
  channelName: 'Hall of Games',
  descriptors: ['server/core/HogReleaseMetadata.js', ...parts],
  probe: 'HogReleaseProbe',
  runningVersion: 'HOG.version',
  runningBuild: 'HOG.buildNumber',
  requiredFile: 'server/core/HogAppUpdate.js',
  // HOG vergleicht Ordnereinträge mit abschließendem „/“, wie KnuddelsServer.listFiles sie liefert.
  prepare({ context, appDir }) {
    context.listReleaseFiles = directory => fs.readdirSync(path.join(appDir, directory), { withFileTypes: true })
      .map(entry => entry.name + (entry.isDirectory() ? '/' : ''));
    require('node:vm').runInContext('KnuddelsServer.listFiles = function (directory) { return listReleaseFiles(directory); };', context);
  },
});
