'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { publish } = require('./userapp-publish.cjs');
const { recyclePath } = require('../emulator/project/Emulator/runtime/recycle');

test('MyChannel Deploy akzeptiert die erzeugte Freigabe und verweigert geänderte Dateien', { skip: process.platform !== 'win32' }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'userapp-integration-'));
  try {
    const input = path.join(root, 'input'), releases = path.join(root, 'releases');
    fs.mkdirSync(path.join(input, 'server'), { recursive: true });
    fs.writeFileSync(path.join(input, 'main.js'), 'synthetisch');
    fs.writeFileSync(path.join(input, 'server', 'app.js'), 'beispiel');
    const result = publish(input, releases, { appName: 'OnlyMen', appVersion: '1.0', buildNumber: 1 });
    const project = path.join(__dirname, 'userapp-release-check', 'Check.csproj');
    const run = args => spawnSync('dotnet', ['run', ...args, '--project', project, '-c', 'Release', '--', releases, 'OnlyMen'], { encoding: 'utf8', windowsHide: true });
    const accepted = run([]);
    assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr);
    assert.match(accepted.stdout, /vollständig geprüft/);
    fs.writeFileSync(path.join(result.target, 'main.js'), 'manipuliert');
    const rejected = run(['--no-build']);
    assert.notEqual(rejected.status, 0, 'Geänderte Dateien dürfen keine gültige Freigabe behalten.');
  } finally { recyclePath(root); }
});
