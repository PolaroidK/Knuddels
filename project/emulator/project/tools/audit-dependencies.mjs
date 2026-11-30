import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Vom Nutzer am 17.11.2026 ausschließlich für diese geprüften Buildabhängigkeiten freigegeben.
const advisory = 'https://github.com/advisories/GHSA-fc5q-39xc-vjpf';
const versions = {
  '@electron/rebuild': '4.2.1', 'app-builder-lib': '26.18.0', 'dmg-builder': '26.18.0',
  'electron-builder': '26.18.0', 'electron-builder-squirrel-windows': '26.18.0',
  fdir: '6.5.0', 'node-gyp': '12.4.0', picomatch: '4.0.7', tinyglobby: '0.2.17',
};

export function reviewAudit(report, lock) {
  if (report.error || !report.vulnerabilities || !report.metadata?.vulnerabilities) throw new Error('Kein vollständiges npm-Audit-Ergebnis.');
  const findings = report.vulnerabilities;
  function approved(name) {
    const visited = new Set();
    let matchedAdvisory = false;
    function visit(current) {
      if (visited.has(current)) return true;
      const item = findings[current];
      if (!item || !versions[current] || !item.nodes?.length || !item.via?.length) return false;
      if (!item.nodes.every(node => lock.packages?.[node]?.dev === true && lock.packages[node].version === versions[current])) return false;
      visited.add(current);
      return item.via.every(cause => {
        if (typeof cause === 'string') return visit(cause);
        const matches = current === 'picomatch' && cause.name === 'picomatch' && cause.url === advisory && cause.range === '<=4.0.7';
        matchedAdvisory ||= matches;
        return matches;
      });
    }
    return visit(name) && matchedAdvisory;
  }
  const rejected = Object.keys(findings).filter(name => !approved(name));
  if (rejected.length) throw new Error(`Nicht freigegebene Sicherheitsfunde: ${rejected.join(', ')}`);
  return Object.keys(findings);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  // Paketordner relativ zur eigenen Skriptlage (project/emulator/project/tools → ../Emulator).
  const root = fileURLToPath(new URL('../Emulator/', import.meta.url));
  const nodeFolder = dirname(process.execPath);
  const npm = [resolve(nodeFolder, 'node_modules/npm/bin/npm-cli.js'),
    resolve(nodeFolder, '../lib/node_modules/npm/bin/npm-cli.js')].find(existsSync);
  if (!npm) throw new Error('Die deklarierte npm-Laufzeit fehlt.');
  function audit(args) {
    const result = spawnSync(process.execPath, [npm, 'audit', '--json', ...args], {
      cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024,
    });
    if (result.error || ![0, 1].includes(result.status)) throw new Error('npm audit konnte nicht vollständig ausgeführt werden.');
    return JSON.parse(result.stdout);
  }
  const production = audit(['--omit=dev']);
  if (production.error || production.metadata?.vulnerabilities?.total !== 0) throw new Error('Sicherheitsprüfung der ausgelieferten Abhängigkeiten fehlgeschlagen.');
  const accepted = reviewAudit(audit([]), JSON.parse(readFileSync(resolve(root, 'package-lock.json'), 'utf8')));
  console.log('Ausgelieferte Abhängigkeiten: keine bekannten Sicherheitsfunde.');
  console.log(accepted.length ? `Freigegebene reine Buildkette für GHSA-fc5q-39xc-vjpf: ${accepted.join(', ')}` : 'Vollständiger Abhängigkeitsbaum: keine bekannten Sicherheitsfunde.');
}
