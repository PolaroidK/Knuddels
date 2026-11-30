const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// Ausschließlich eigene, entbehrliche Arbeitsdateien. Keine Produktdatenlöschung.
function recyclePath(target, options = {}) {
    const root = path.resolve(options.root || os.tmpdir());
    const absolute = path.resolve(target);
    const relative = path.relative(root, absolute);
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
        throw new Error('Papierkorbziel liegt außerhalb des freigegebenen Arbeitsbereichs.');
    }
    let current = root;
    for (const part of relative.split(path.sep)) {
        current = path.join(current, part);
        if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) {
            throw new Error('Verknüpfungen sind kein Papierkorbziel für Arbeitsdateien.');
        }
    }
    if (!fs.existsSync(absolute)) return;
    if (process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted') {
        fs.rmSync(absolute, { recursive: true, force: true });
        return;
    }
    if (process.platform !== 'win32') throw new Error('Für lokale Arbeitsdateien ist ein Windows-Papierkorb erforderlich.');
    const script = `$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName Microsoft.VisualBasic; ` +
        `$item = Get-Item -LiteralPath $env:EMULATOR_RECYCLE_TARGET -Force; ` +
        `if ($item.PSIsContainer) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($item.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin') } ` +
        `else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($item.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin') }`;
    const shell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    execFileSync(shell, ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script], {
        windowsHide: true, stdio: 'pipe', env: { ...process.env, EMULATOR_RECYCLE_TARGET: absolute }, timeout: 60000,
    });
    if (fs.existsSync(absolute)) throw new Error('Die Arbeitsdatei wurde nicht in den Papierkorb verschoben.');
}

module.exports = { recyclePath };
