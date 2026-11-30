import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewAudit } from './audit-dependencies.mjs';

function fixture() {
  const report = { metadata: { vulnerabilities: { total: 2 } }, vulnerabilities: {
    picomatch: { nodes: ['node_modules/picomatch'], via: [{ name: 'picomatch',
      url: 'https://github.com/advisories/GHSA-fc5q-39xc-vjpf', range: '<=4.0.7' }] },
    tinyglobby: { nodes: ['node_modules/tinyglobby'], via: ['picomatch'] },
  } };
  const lock = { packages: { 'node_modules/picomatch': { dev: true, version: '4.0.7' },
    'node_modules/tinyglobby': { dev: true, version: '0.2.17' } } };
  return { report, lock };
}

test('Die Ausnahme akzeptiert nur die freigegebene reine Buildkette', () => {
  const { report, lock } = fixture();
  assert.deepEqual(reviewAudit(report, lock), ['picomatch', 'tinyglobby']);
  lock.packages['node_modules/picomatch'].dev = false;
  assert.throws(() => reviewAudit(report, lock), /Nicht freigegebene/);
});

test('Neue Advisories, Versionen, Ursachen und unvollständige Audits werden nicht freigegeben', () => {
  for (const change of [
    ({ report }) => { report.vulnerabilities.picomatch.via[0].url = 'https://github.com/advisories/NEU'; },
    ({ lock }) => { lock.packages['node_modules/picomatch'].version = '4.0.6'; },
    ({ report }) => { report.vulnerabilities.tinyglobby.via.push('unbekannt'); },
    ({ report }) => { report.vulnerabilities.picomatch.via = []; },
    ({ report }) => { report.vulnerabilities.picomatch.nodes = []; },
    ({ report }) => { report.vulnerabilities.picomatch.via = ['tinyglobby']; },
    ({ report }) => { report.error = { code: 'ENETWORK' }; },
  ]) {
    const sample = fixture();
    change(sample);
    assert.throws(() => reviewAudit(sample.report, sample.lock));
  }
});
