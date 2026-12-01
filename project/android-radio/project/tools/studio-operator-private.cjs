'use strict';
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '../../../../build/android-radio/studio-operator-private');
const fail = () => { throw Object.assign(Error('private_artifact_protection_required'), { code: 'private_artifact_protection_required' }); };
const normal = value => process.platform === 'win32' ? path.resolve(value).toLowerCase() : path.resolve(value);
function validatePrivatePath(file) {
  if (!file || !path.isAbsolute(file)) fail();
  const relative = path.relative(ROOT, path.resolve(file));
  // Nur eine konkrete Jobablage schützen, niemals den gemeinsamen Stamm oder build/.
  if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep).length < 2) fail();
  let ancestor = fs.existsSync(file) ? file : path.dirname(file);
  while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
  if (normal(fs.realpathSync(ancestor)) !== normal(ancestor)) fail();
}
const WINDOWS_ACL = String.raw`
$ErrorActionPreference='Stop'
$target=$env:STUDIO_PRIVATE_ACL_PATH
$kind=$env:STUDIO_PRIVATE_ACL_KIND
$current=[System.Security.Principal.WindowsIdentity]::GetCurrent().User
$allowed=@($current.Value,'S-1-5-18','S-1-5-32-544') | Select-Object -Unique
$existing=Get-Acl -LiteralPath $target
if ($existing.GetOwner([System.Security.Principal.SecurityIdentifier]).Value -notin $allowed) { throw 'owner' }
if ($env:STUDIO_PRIVATE_ACL_APPLY -eq '1') {
  if ($kind -notin @('directory','file')) { throw 'kind' }
  $acl=$existing
  $acl.SetAccessRuleProtection($true,$false)
  foreach ($rule in @($acl.GetAccessRules($true,$false,[System.Security.Principal.SecurityIdentifier]))) {
    $acl.RemoveAccessRuleSpecific($rule)
  }
  foreach ($value in $allowed) {
    $sid=[System.Security.Principal.SecurityIdentifier]::new($value)
    if ($kind -eq 'directory') {
      $rule=[System.Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
    } else { $rule=[System.Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','Allow') }
    $acl.AddAccessRule($rule)
  }
  if ($kind -eq 'directory') {
    [System.IO.FileSystemAclExtensions]::SetAccessControl([System.IO.DirectoryInfo]::new($target),$acl)
  } else {
    [System.IO.FileSystemAclExtensions]::SetAccessControl([System.IO.FileInfo]::new($target),$acl)
  }
}
$actual=Get-Acl -LiteralPath $target
$rules=@($actual.GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier]))
if (!$actual.AreAccessRulesProtected -or $rules.Count -ne $allowed.Count) { throw 'protection' }
foreach ($value in $allowed) {
  $matching=@($rules | Where-Object { $_.IdentityReference.Value -eq $value })
  if ($matching.Count -ne 1) { throw 'principal' }
  $rule=$matching[0]
  if ($rule.IsInherited -or $rule.AccessControlType -ne 'Allow' -or $rule.FileSystemRights -ne 'FullControl') { throw 'rights' }
  if ($kind -eq 'directory' -and $rule.InheritanceFlags -ne 'ContainerInherit,ObjectInherit') { throw 'inheritance' }
  if ($kind -eq 'file' -and $rule.InheritanceFlags -ne 'None') { throw 'fileInheritance' }
}
if ($actual.GetOwner([System.Security.Principal.SecurityIdentifier]).Value -notin $allowed) { throw 'owner' }
Write-Output '{"protected":true,"principals":3}'
`;
function protect(file, kind, apply = true) {
  validatePrivatePath(kind === 'directory' ? path.join(file, '.guard') : file);
  if (!fs.existsSync(file) || normal(fs.realpathSync(file)) !== normal(file)) fail();
  if (process.platform === 'win32') {
    const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_ACL], {
      windowsHide: true, maxBuffer: 16384, env: { ...process.env, STUDIO_PRIVATE_ACL_PATH: file,
        STUDIO_PRIVATE_ACL_KIND: kind, STUDIO_PRIVATE_ACL_APPLY: apply ? '1' : '0' } });
    if (result.error || result.status !== 0) fail();
    let proof; try { proof = JSON.parse(result.stdout.toString().trim()); } catch { fail(); }
    if (proof?.protected !== true || proof.principals !== 3) fail();
  } else {
    const mode = kind === 'directory' ? 0o700 : 0o600;
    if (fs.statSync(file).uid !== process.getuid()) fail();
    if (apply) fs.chmodSync(file, mode);
    if ((fs.statSync(file).mode & 0o777) !== mode) fail();
  }
  return { protected: true, platform: process.platform };
}
async function openPrivateFile(file) {
  validatePrivatePath(file);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  protect(path.dirname(file), 'directory');
  const handle = await fs.promises.open(file, 'wx', 0o600);
  try { protect(file, 'file'); return handle; } catch (error) { await handle.close(); throw error; }
}
function assertPrivateFile(file) {
  validatePrivatePath(file);
  protect(path.dirname(file), 'directory', false);
  return protect(file, 'file', false);
}
module.exports = { ROOT, validatePrivatePath, openPrivateFile, assertPrivateFile };
