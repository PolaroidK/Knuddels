// Entbehrliche eigene Build-Dateien bleiben auf Entwicklungsrechnern wiederherstellbar.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { BUILD_ROOT: build } = require('./areaPaths');

function recycleBuild(target) {
  const resolved = path.resolve(target), relative = path.relative(build, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Ungültiger temporärer Buildpfad.');
  if (!fs.existsSync(resolved)) return;
  for (let current = resolved; ; current = path.dirname(current)) {
    if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Verknüpfter Buildpfad wird nicht bereinigt.');
    if (current === path.dirname(current)) break;
  }
  function rejectLinks(file) {
    const entry = fs.lstatSync(file);
    if (entry.isSymbolicLink()) throw new Error('Verknüpfter Buildinhalt wird nicht bereinigt.');
    if (entry.isDirectory()) fs.readdirSync(file).forEach(name => rejectLinks(path.join(file, name)));
  }
  rejectLinks(resolved);
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted') {
    fs.rmSync(resolved, { recursive: true, force: true });
  } else if (process.platform === 'win32') {
    const method = fs.lstatSync(resolved).isDirectory() ? 'DeleteDirectory' : 'DeleteFile';
    const command = 'Add-Type -AssemblyName Microsoft.VisualBasic; ' +
      '[Microsoft.VisualBasic.FileIO.FileSystem]::' + method + '($env:HOG_RECYCLE_DIRECTORY, ' +
      '[Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)';
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', command],
      { windowsHide: true, stdio: 'pipe', env: { ...process.env, HOG_RECYCLE_DIRECTORY: resolved } });
  } else if (process.platform === 'darwin') {
    execFileSync('osascript', ['-e', 'on run argv', '-e', 'tell application "Finder" to delete POSIX file (item 1 of argv)', '-e', 'end run', resolved]);
  } else {
    execFileSync('gio', ['trash', '--', resolved]);
  }
}

module.exports = { recycleBuild };
