import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

const importPattern = /^import \{([^}]*)\} from '(\.[^']+\.mjs)';$/gm;
const declarationPattern = /^(?:export )?(?:async )?(?:function|class|const|let|var) ([A-Za-z_$][\w$]*)/gm;
const exportPattern = /^export (?:async )?(?:function|class|const|let|var) ([A-Za-z_$][\w$]*)/gm;

// Setzt die fachlichen ES-Module in Abhängigkeitsreihenfolge zu einem Script
// zusammen. Fehlende Exporte, Kreise und doppelte Namen brechen ab.
export function bundleModules(entry, base = dirname(entry)) {
  const modules = new Map(), active = [], names = new Map();
  const label = path => relative(base, path).replaceAll('\\', '/');
  function visit(path) {
    if (active.includes(path)) throw new Error('Zirkuläre Modulabhängigkeit: ' + [...active.slice(active.indexOf(path)), path].map(label).join(' → '));
    if (modules.has(path)) return modules.get(path);
    active.push(path);
    const source = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path)).replace(/\r\n?/g, '\n');
    for (const [, list, target] of source.matchAll(importPattern)) {
      const dependency = visit(resolve(dirname(path), target));
      for (const name of list.split(',').map(part => part.trim()).filter(Boolean)) {
        if (!/^[A-Za-z_$][\w$]*$/.test(name)) throw new Error('Nicht unterstützter Import in ' + label(path) + ': ' + name);
        if (!dependency.exports.has(name)) throw new Error('Unbekannter Export ' + name + ' für ' + label(path));
      }
    }
    const code = source.replace(importPattern, '').replace(/^export /gm, '');
    if (/^(?:import|export)\b/m.test(source.replace(importPattern, '').replace(exportPattern, ''))) throw new Error('Nicht unterstützte Modulsyntax: ' + label(path));
    for (const [, name] of source.matchAll(declarationPattern)) {
      if (names.has(name)) throw new Error('Doppelter Modulname ' + name + ': ' + names.get(name) + ' und ' + label(path));
      names.set(name, label(path));
    }
    active.pop();
    const result = { path, label: label(path), code: code.trim(), exports: new Set([...source.matchAll(exportPattern)].map(match => match[1])) };
    modules.set(path, result);
    return result;
  }
  visit(resolve(entry));
  return [...modules.values()].map(module => '// Modul: ' + module.label + '\n' + module.code + '\n').join('\n');
}
