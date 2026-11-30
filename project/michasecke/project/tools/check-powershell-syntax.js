'use strict';
const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');

function check(options = {}) {
  const spawn = options.spawn || childProcess.spawnSync;
  const report = options.report || console.log;
  const candidates = (options.platform || process.platform) === 'win32' ? ['powershell.exe', 'pwsh'] : ['pwsh'];
  let interpreter;
  for (const candidate of candidates) {
    const probe = spawn(candidate, ['-NoProfile', '-NonInteractive', '-Command', 'exit 0'], { encoding: 'utf8' });
    if (probe.error && probe.error.code === 'ENOENT') continue;
    if (probe.error || probe.status !== 0) {
      report(`PowerShell nicht geprüft: ${candidate} konnte nicht gestartet werden (${probe.error ? probe.error.code : probe.status}).`);
      return 2;
    }
    interpreter = candidate; break;
  }
  if (!interpreter) { report('PowerShell nicht geprüft: kein Interpreter verfügbar. CI-/Releaseprüfung unvollständig.'); return 2; }
  const scripts = fs.readdirSync(__dirname).filter(name => name.endsWith('.ps1')).sort();
  for (const name of scripts) {
    const filePath = path.join(__dirname, name).replace(/'/g, "''");
    const command = `$parseErrors=@();[void][System.Management.Automation.Language.Parser]::ParseFile('${filePath}',[ref]$null,[ref]$parseErrors);if($parseErrors.Count){$parseErrors|ForEach-Object{Write-Error $_};exit 1}`;
    const result = spawn(interpreter, ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8' });
    if (result.error || result.status === null) { report(`PowerShell nicht geprüft: Prozessabbruch bei ${name}.`); return 2; }
    if (result.status !== 0) { report(`${name} enthält PowerShell-Syntaxfehler.\n${result.stderr || result.stdout}`); return 1; }
  }
  report(`PowerShell-Syntaxprüfung erfolgreich: ${scripts.length} Skripte (${interpreter}).`);
  return 0;
}
if (require.main === module) process.exitCode = check();
module.exports = { check };
