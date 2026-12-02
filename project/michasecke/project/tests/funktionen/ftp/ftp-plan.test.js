// Stufe 3: FTP-Werkzeuge – Löschplan nur für tatsächlich entfernte Dateien, app.config zuletzt, fremde Manifeste
// abgelehnt; PowerShell-Werkzeuge sind syntaktisch gültig (ohne Zugangsdaten und ohne Verbindung).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir } = require('../../../../../tools/testing/paths.cjs');
const planner = require('../../../tools/create-ftp-deploy-plan');
const { check } = require('../../../tools/check-powershell-syntax');

test('Deploy-Plan lädt nur Geändertes hoch, löscht nur Entferntes und aktiviert app.config zuletzt', t => {
  const directory = tempDir('michasecke', { t, prefix: 'ftp-plan-' });
  fs.mkdirSync(path.join(directory, 'server'));
  fs.writeFileSync(path.join(directory, 'server', 'feature.js'), 'neu');
  fs.writeFileSync(path.join(directory, 'main.js'), 'main');
  fs.writeFileSync(path.join(directory, 'app.config'), 'version=1');
  const current = planner.createManifest(directory);
  assert.equal(planner.validateManifest(current).valid, true);
  assert.equal(planner.validateManifest({ schemaVersion: 1, application: 'fremd', files: [] }).valid, false);

  const unchanged = planner.createDeployPlan(current, current, false);
  assert.deepEqual([unchanged.mode, unchanged.uploadPaths, unchanged.deletePaths], ['incremental', [], []]);
  const previous = JSON.parse(JSON.stringify(current));
  previous.files.find(file => file.path === 'server/feature.js').sha256 = '0'.repeat(64);
  previous.files.push({ path: 'server/old.js', sha256: '1'.repeat(64), size: 3 });
  const changed = planner.createDeployPlan(current, previous, false);
  assert.deepEqual([changed.uploadPaths, changed.deletePaths], [['server/feature.js'], ['server/old.js']]);
  const full = planner.createDeployPlan(current, null, false);
  assert.equal(full.mode, 'full');
  assert.equal(full.uploadPaths.at(-1), 'app.config');
});

test('PowerShell-Werkzeuge sind syntaktisch gültig', t => {
  const lines = [];
  const result = check({ report: line => lines.push(line) });
  if (result === 2) return t.skip(lines.join(' '));
  assert.equal(result, 0, lines.join('\n'));
});
