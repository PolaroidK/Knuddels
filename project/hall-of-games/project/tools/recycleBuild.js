// Entbehrliche eigene Build-Dateien bleiben auf Entwicklungsrechnern wiederherstellbar.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { BUILD_ROOT: build } = require('./areaPaths');

// Der Papierkorb kann kurzzeitig ablehnen (unter Windows etwa „nicht unterstützt“).
const RETRY_PAUSES = [250, 500, 1000];

function pauseSync(milliseconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

// Begrenzte Wiederholungen; nach dem letzten Versuch bleibt das Ziel erhalten und der Fehler wird gemeldet.
function withRetries(operation, target, pause = pauseSync) {
  for (let attempt = 0; ; attempt += 1) {
    try { return operation(); } catch (error) {
      if (attempt >= RETRY_PAUSES.length || !fs.existsSync(target)) throw error;
      pause(RETRY_PAUSES[attempt]);
    }
  }
}

function recycleBuild(target, { run = execFileSync, pause = pauseSync } = {}) {
  const resolved = path.resolve(target), relative = path.relative(build, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Ungültiger temporärer Buildpfad.');
  if (!fs.existsSync(resolved)) return;
  function rejectLinkedPath() {
    for (let current = resolved; ; current = path.dirname(current)) {
      if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Verknüpfter Buildpfad wird nicht bereinigt.');
      if (current === path.dirname(current)) break;
    }
  }
  function rejectLinks(file) {
    const entry = fs.lstatSync(file);
    if (entry.isSymbolicLink()) throw new Error('Verknüpfter Buildinhalt wird nicht bereinigt.');
    if (entry.isDirectory()) fs.readdirSync(file).forEach(name => rejectLinks(path.join(file, name)));
  }
  function checkTarget() { rejectLinkedPath(); rejectLinks(resolved); }
  checkTarget();
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted') {
    fs.rmSync(resolved, { recursive: true, force: true });
    return;
  }
  // Vor jeder Wiederholung wird das Ziel erneut auf Verknüpfungen geprüft.
  withRetries(() => moveToTrash(resolved, run), resolved, milliseconds => { pause(milliseconds); checkTarget(); });
}

function moveToTrash(resolved, run) {
  if (process.platform === 'win32') {
    const method = fs.lstatSync(resolved).isDirectory() ? 'DeleteDirectory' : 'DeleteFile';
    const command = 'Add-Type -AssemblyName Microsoft.VisualBasic; ' +
      '[Microsoft.VisualBasic.FileIO.FileSystem]::' + method + '($env:HOG_RECYCLE_DIRECTORY, ' +
      '[Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)';
    run('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', command],
      { windowsHide: true, stdio: 'pipe', env: { ...process.env, HOG_RECYCLE_DIRECTORY: resolved } });
  } else if (process.platform === 'darwin') {
    run('osascript', ['-e', 'on run argv', '-e', 'tell application "Finder" to delete POSIX file (item 1 of argv)', '-e', 'end run', resolved]);
  } else {
    run('gio', ['trash', '--', resolved]);
  }
}

module.exports = { recycleBuild, withRetries, RETRY_PAUSES };
