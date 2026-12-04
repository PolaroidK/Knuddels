'use strict';
const TOOLS = require('node:path').resolve(__dirname, '../..');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { ROOT, openPrivateFile, assertPrivateFile, validatePrivatePath } = require('../../studio-operator-private.cjs');
test('Eigene synthetische Jobablage schützt Originaldateien und erkennt fremde Leserechte', async () => {
  const directory = path.join(ROOT, 'acl-fixture-' + crypto.randomUUID());
  const file = path.join(directory, 'synthetic.jsonl');
  const metadata = { platform: process.platform, syntheticOnly: true, cloudWrites: false };
  fs.mkdirSync(directory, { recursive: true });
  const outside = path.join(path.dirname(ROOT), 'not-private.jsonl');
  assert.throws(() => validatePrivatePath(outside));
  assert.throws(() => validatePrivatePath(path.join(ROOT, 'no-job.jsonl')));
  try {
    const handle = await openPrivateFile(file);
    try { await handle.writeFile('{"synthetic":true}\n'); } finally { await handle.close(); }
    assert.equal(assertPrivateFile(file).protected, true);
    await assert.rejects(openPrivateFile(file), error => error.code === 'EEXIST');
    if (process.platform === 'win32') {
      const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', String.raw`
$ErrorActionPreference='Stop'
$acl=Get-Acl -LiteralPath $env:STUDIO_ACL_FIXTURE
$sid=[System.Security.Principal.SecurityIdentifier]::new('S-1-1-0')
$acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($sid,'Read','Allow'))
[System.IO.FileSystemAclExtensions]::SetAccessControl([System.IO.FileInfo]::new($env:STUDIO_ACL_FIXTURE),$acl)
`], { windowsHide: true, env: { ...process.env, STUDIO_ACL_FIXTURE: file }, maxBuffer: 8192 });
      assert.equal(result.status, 0, 'Synthetisches zusätzliches Leserecht muss erzeugt werden können.');
    } else fs.chmodSync(file, 0o644);
    assert.throws(() => assertPrivateFile(file), error => error.code === 'private_artifact_protection_required');
    const junction = path.join(directory, 'escape');
    fs.symlinkSync(path.dirname(ROOT), junction, process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => validatePrivatePath(path.join(junction, 'outside.jsonl')));
    fs.unlinkSync(junction);
    Object.assign(metadata, { protectedBeforeContent: true, broadReadRejected: true, overwriteRejected: true, junctionRejected: true });
  } finally {
    // Ausschließlich die oben erzeugte, eindeutig gebundene eigene Fixture entfernen.
    assert.equal(path.dirname(directory), ROOT);
    assert.match(path.basename(directory), /^acl-fixture-[0-9a-f-]{36}$/);
    fs.rmSync(directory, { recursive: true, force: true });
  }
  const destination = path.resolve(TOOLS, '../../../build/android-radio/studio-operator-guard/acl-verification.json');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, JSON.stringify({ ...metadata, checkedAt: new Date().toISOString() }, null, 2));
});
