'use strict';
const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');

// Parst alle Skripte in einem einzigen PowerShell-Prozess; 0 = gültig, 1 = Syntaxfehler, 2 = nicht prüfbar.
function check(options = {}) {
  const spawn = options.spawn || childProcess.spawnSync;
  const report = options.report || console.log;
  const candidates = (options.platform || process.platform) === 'win32' ? ['powershell.exe', 'pwsh'] : ['pwsh'];
  const scripts = fs.readdirSync(__dirname).filter(name => name.endsWith('.ps1')).sort();
  const list = scripts.map(name => `'${path.join(__dirname, name).replace(/'/g, "''")}'`).join(',');
  const command = `$failed=$false;foreach($file in @(${list})){$parseErrors=@();[void][System.Management.Automation.Language.Parser]::ParseFile($file,[ref]$null,[ref]$parseErrors);if($parseErrors.Count){$failed=$true;$parseErrors|ForEach-Object{[Console]::Error.WriteLine($file + ": " + $_)}}};if($failed){exit 1}`;
  for (const candidate of candidates) {
    const result = spawn(candidate, ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8' });
    if (result.error && result.error.code === 'ENOENT') continue;
    if (result.error || result.status === null || result.status > 1) {
      report(`PowerShell nicht geprüft: ${candidate} konnte nicht ausgeführt werden (${result.error ? result.error.code : result.status}).`);
      return 2;
    }
    if (result.status !== 0) { report(`PowerShell-Syntaxfehler:
${result.stderr || result.stdout}`); return 1; }
    report(`PowerShell-Syntaxprüfung erfolgreich: ${scripts.length} Skripte (${candidate}).`);
    return 0;
  }
  report('PowerShell nicht geprüft: kein Interpreter verfügbar. CI-/Releaseprüfung unvollständig.');
  return 2;
}
if (require.main === module) process.exitCode = check();
module.exports = { check };
