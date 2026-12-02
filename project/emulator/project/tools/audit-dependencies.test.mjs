import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewAudit } from './audit-dependencies.mjs';

const clean = () => ({ metadata: { vulnerabilities: { total: 0 } }, vulnerabilities: {} });

test('Ein Audit ohne Funde besteht', () => {
  assert.doesNotThrow(() => reviewAudit(clean(), 'Test'));
});

test('Jeder Fund bricht ab, auch in reinen Buildabhängigkeiten', () => {
  const report = clean();
  report.metadata.vulnerabilities.total = 1;
  report.vulnerabilities.picomatch = { nodes: ['node_modules/picomatch'],
    via: [{ name: 'picomatch', url: 'https://github.com/advisories/GHSA-fc5q-39xc-vjpf', range: '<=4.0.7' }] };
  assert.throws(() => reviewAudit(report, 'Test'), /Sicherheitsfunde im Test: picomatch/);
});

test('Unvollständige oder widersprüchliche Audits brechen ab', () => {
  for (const change of [
    report => { report.error = { code: 'ENETWORK' }; },
    report => { delete report.vulnerabilities; },
    report => { delete report.metadata; },
    report => { report.metadata.vulnerabilities.total = 2; },
  ]) {
    const report = clean();
    change(report);
    assert.throws(() => reviewAudit(report, 'Test'));
  }
});
