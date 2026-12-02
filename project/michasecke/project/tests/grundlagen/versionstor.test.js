// Stufe 1: gemeinsamer Versionstor-Vertrag am echten AppRunner auf einer Kopie des gebauten Stands.
// Voraussetzung: npm run build (der Test meldet einen fehlenden Stand ausdrücklich).
const { defineVersionGateTest } = require('../../../../tools/testing/version-gate.cjs');

defineVersionGateTest({
  area: 'michasecke',
  appName: 'Michasecke',
  channelName: 'michasecke',
  // Michasecke-Updates fordern MCMs an (Zugriffsregel in michasecke-update.test.js).
  privilege: 'isChannelModerator',
  descriptors: ['server/release-metadata.js'],
  probe: 'MichaseckeReleaseProbe',
  runningVersion: 'config.version',
  runningBuild: 'config.buildNumber',
  requiredFile: 'server/services/app-update-inspection-service.js',
  partialUploadError: /Unvollständiges Updatepaket/,
});
