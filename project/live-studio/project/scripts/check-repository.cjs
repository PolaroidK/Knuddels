'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const rules = JSON.parse(read('agent-rules.json'));
execFileSync(process.execPath, [path.join(__dirname, 'compose-ui.cjs'), '--check'], { stdio: 'inherit' });
assert.equal(rules.schema_version, 1);
assert.equal(rules.standard_source.version, rules.common_standard.version);
assert.match(rules.standard_source.sha256, /^[a-f0-9]{64}$/);
assert.ok(read('AGENTS.md').includes(rules.common_standard.prompt.agent_instructions.entry_file.content.replaceAll('agent-rules.json', rules.repository_rules.rules_file)));
assert.equal(rules.repository_rules.scope, '.');
assert.equal(rules.repository_rules.includes_descendants, true);
function sections(items) {
  assert.ok(Array.isArray(items));
  for (const item of items) {
    assert.equal(typeof item.title, 'string');
    assert.ok(Array.isArray(item.content) && item.content.every(line => typeof line === 'string'));
    sections(item.sections);
  }
}
sections(rules.repository_rules.sections);
const scopes = new Set();
for (const area of rules.area_rules) {
  assert.match(area.scope, /^(?![/.])(?!.*(?:^|\/)\.\.(?:\/|$))(?!.*\\)[^:]+$/);
  assert.ok(!scopes.has(area.scope) && fs.statSync(path.join(root, area.scope)).isDirectory());
  assert.equal(typeof area.includes_descendants, 'boolean');
  scopes.add(area.scope); sections(area.sections);
}
const files = [...new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  { cwd: root, encoding: 'utf8' }).split('\0'))].filter(file => file && fs.existsSync(path.join(root, file)));
assert.deepEqual(files.filter(file => /(^|\/)AGENTS(?:\.override)?\.md$/i.test(file)), ['AGENTS.md']);
assert.deepEqual(files.filter(file => /(^|\/)readme(?:\.[^/]*)?$/i.test(file)), ['README.md']);
assert.equal(rules.repository_rules.rules_file, 'agent-rules.json');
assert.ok(!files.includes('agents-rules.json'));
assert.ok(!files.some(file => /^(build|dist)\//.test(file)));
let links = 0;
for (const file of files.filter(file => /\.(md|txt)$/i.test(file) && (file === 'README.md' || file.startsWith('project/live-studio/') || file.startsWith('project/docs/')))) {
  const text = read(file);
  const targets = [...text.matchAll(/!?\[[^\]\n]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)].map(match => match[1]);
  targets.push(...[...text.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1]));
  for (let target of targets) {
    if (/^(?:[a-z]+:|#|\/\/)/i.test(target)) continue;
    target = decodeURIComponent(target.split('#')[0]);
    if (!target) continue;
    assert.ok(fs.existsSync(path.resolve(root, path.dirname(file), target)), `${file}: fehlendes Linkziel ${target}`);
    links++;
  }
}
for (const file of files.filter(file => /^\.github\/workflows\/.*\.ya?ml$/.test(file))) {
  const text = read(file);
  for (const action of text.matchAll(/uses:\s*([\w.-]+\/[\w./-]+)@([^\s#]+)/g)) {
    assert.match(action[2], /^[a-f0-9]{40}$/, `${file}: Action ohne vollständige Commit-SHA`);
  }
  for (const upload of text.split(/\n\s*-\s+(?:uses:|name:)/).filter(step => step.includes('actions/upload-artifact@'))) {
    assert.match(upload, /retention-days:\s*1\s*(?:\n|$)/, `${file}: Artefaktfrist`);
  }
}
console.log(`Lokale Regeln, eindeutige Einstiege, Struktur, ${links} Linkziele und CI-Vorgaben geprüft.`);
