'use strict';
const assert = require('assert');
const fs = require('fs');
const { buildRoot } = require('../../tools/project-layout');
const { recycleBuild } = require('../../tools/recycle-build');
fs.mkdirSync(buildRoot, { recursive: true });
const path = require('path');
const planner = require('../../tools/create-ftp-deploy-plan');

const temporaryDirectory = fs.mkdtempSync(path.join(buildRoot, 'michasecke-ftp-plan-'));
try {
  fs.mkdirSync(path.join(temporaryDirectory, 'server'));
  fs.writeFileSync(path.join(temporaryDirectory, 'server', 'feature.js'), 'neu');
  fs.writeFileSync(path.join(temporaryDirectory, 'main.js'), 'main');
  fs.writeFileSync(path.join(temporaryDirectory, 'app.config'), 'version=1');
  const current = planner.createManifest(temporaryDirectory);
  assert.strictEqual(planner.validateManifest(current).valid, true);
  assert.strictEqual(current.files.length, 3);

  const unchanged = planner.createDeployPlan(current, current, false);
  assert.deepStrictEqual(unchanged.uploadPaths, []);
  assert.deepStrictEqual(unchanged.deletePaths, []);
  assert.strictEqual(unchanged.mode, 'incremental');

  const previous = JSON.parse(JSON.stringify(current));
  previous.files.find(file => file.path === 'server/feature.js').sha256 = '0'.repeat(64);
  previous.files.push({ path: 'server/old.js', sha256: '1'.repeat(64), size: 3 });
  const changed = planner.createDeployPlan(current, previous, false);
  assert.deepStrictEqual(changed.uploadPaths, ['server/feature.js']);
  assert.deepStrictEqual(changed.deletePaths, ['server/old.js']);

  const full = planner.createDeployPlan(current, null, false);
  assert.strictEqual(full.mode, 'full');
  assert.strictEqual(full.uploadPaths[full.uploadPaths.length - 1], 'app.config');
  assert(planner.deploymentPriority('main.js') > planner.deploymentPriority('server/feature.js'));
  assert.strictEqual(planner.validateManifest({ schemaVersion: 1, application: 'fremd', files: [] }).valid, false);
} finally {
  recycleBuild(temporaryDirectory);
}
