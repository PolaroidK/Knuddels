// Stufe 1: gemeinsamer Versionstor-Vertrag am echten AppRunner auf einer Kopie des gebauten Stands.
// Voraussetzung: npm run build (der Test meldet einen fehlenden Stand ausdrücklich).
const { defineVersionGateTest } = require('../../../../tools/testing/version-gate.cjs');

defineVersionGateTest({
  area: 'only-men',
  appName: 'OnlyMen',
  descriptors: ['server/core/OnlyMenRelease.js'],
  probe: 'OnlyMenReleaseProbe',
  runningVersion: 'OM.version',
  runningBuild: 'OM.buildNumber',
  requiredFile: 'server/core/OnlyMenApplication.js',
});
