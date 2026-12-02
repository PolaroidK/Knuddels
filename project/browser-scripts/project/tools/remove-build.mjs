import { existsSync, lstatSync, readdirSync, rmSync } from 'node:fs';
import { resolve, relative, isAbsolute, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Löscht ausschließlich eigene temporäre Builddateien unter build/browser-scripts/ im Repository-Stamm
// (relativ zur Bereichswurzel project/browser-scripts/) direkt; Verknüpfungen werden nie verfolgt.
export function removeBuild(target, buildRoot = new URL('../../../../build/browser-scripts/', import.meta.url)) {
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
  rmSync(resolved, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}
