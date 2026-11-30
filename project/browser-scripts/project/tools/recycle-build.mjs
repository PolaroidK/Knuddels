import { existsSync, lstatSync, readdirSync, rmSync } from 'node:fs';
import { resolve, relative, isAbsolute, dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Nur eigene temporäre Builddateien unter build/browser-scripts/ im Repository-Stamm (relativ zur
// Bereichswurzel project/browser-scripts/); lokale Dateien bleiben wiederherstellbar.
export function recycleBuild(target, buildRoot = new URL('../../../../build/browser-scripts/', import.meta.url)) {
  const base = buildRoot instanceof URL ? resolve(fileURLToPath(buildRoot)) : resolve(buildRoot);
  const resolved = resolve(target), child = relative(base, resolved);
  if (!child || child.startsWith('..') || isAbsolute(child)) throw new Error('Ungültiger temporärer Buildpfad.');
  if (!existsSync(resolved)) return;
  for (let current = resolved; ; current = dirname(current)) {
    if (lstatSync(current).isSymbolicLink()) throw new Error('Verknüpfter Buildpfad wird nicht bereinigt.');
    if (current === dirname(current)) break;
  }
  function rejectLinks(path) {
    const entry = lstatSync(path);
    if (entry.isSymbolicLink()) throw new Error('Verknüpfter Buildinhalt wird nicht bereinigt.');
    if (entry.isDirectory()) for (const name of readdirSync(path)) rejectLinks(join(path, name));
  }
  rejectLinks(resolved);
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted') {
    rmSync(resolved, { recursive: true, force: true });
  } else if (process.platform === 'win32') {
    const method = lstatSync(resolved).isDirectory() ? 'DeleteDirectory' : 'DeleteFile';
    const command = 'Add-Type -AssemblyName Microsoft.VisualBasic; ' +
      `[Microsoft.VisualBasic.FileIO.FileSystem]::${method}($env:BROWSERSCRIPTS_RECYCLE_PATH, ` +
      '[Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)';
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', command],
      { windowsHide: true, stdio: 'pipe', env: { ...process.env, BROWSERSCRIPTS_RECYCLE_PATH: resolved } });
  } else if (process.platform === 'darwin') {
    execFileSync('osascript', ['-e', 'on run argv', '-e', 'tell application "Finder" to delete POSIX file (item 1 of argv)', '-e', 'end run', resolved]);
  } else {
    execFileSync('gio', ['trash', '--', resolved]);
  }
}
