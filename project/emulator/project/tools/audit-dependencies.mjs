import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Ausgelieferter und vollständiger Abhängigkeitsbaum müssen frei von bekannten Sicherheitsfunden sein; es gibt keine Ausnahmen.
export function reviewAudit(report, scope) {
  if (report.error || !report.vulnerabilities || typeof report.metadata?.vulnerabilities?.total !== 'number') {
    throw new Error(`Kein vollständiges npm-Audit-Ergebnis (${scope}).`);
  }
  const findings = Object.keys(report.vulnerabilities);
  if (findings.length || report.metadata.vulnerabilities.total !== 0) {
    throw new Error(`Sicherheitsfunde im ${scope}: ${findings.join(', ') || report.metadata.vulnerabilities.total}`);
  }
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
  reviewAudit(audit(['--omit=dev']), 'ausgelieferten Abhängigkeitsbaum');
  console.log('Ausgelieferte Abhängigkeiten: keine bekannten Sicherheitsfunde.');
  reviewAudit(audit([]), 'vollständigen Abhängigkeitsbaum');
  console.log('Vollständiger Abhängigkeitsbaum: keine bekannten Sicherheitsfunde.');
}
