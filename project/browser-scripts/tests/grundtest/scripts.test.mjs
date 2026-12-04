import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { root, build, distributionEntries, distributionPath } from '../../tools/build.mjs';

// Grundtest des Produkts: Jedes registrierte Script ist aus seinen Quellen reproduzierbar gebaut, syntaktisch
// ausführbar und trägt die gemeinsame Produktversion; die mitgelieferten Daten sind gültig.
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

test('dist/ entspricht byteweise dem Neubau aus den Quellen', () => {
  build({ check: true });
});

for (const { name } of distributionEntries) {
  test(`${name}: ausgeliefertes Script ist gültiges JavaScript mit Namen und Produktversion`, () => {
    const file = distributionPath(name), script = readFileSync(file, 'utf8');
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(script, /^\/\/ @name\s+\S/m);
    assert.deepEqual([...script.matchAll(/^\/\/ @version[ \t]+(\S+)[ \t]*$/gm)].map(match => match[1]), [version]);
  });
}

test('Standard-Warntexte und Einstellungsbeispiel sind gültiges JSON ohne persönlichen API-Schlüssel', () => {
  JSON.parse(readFileSync(join(root, 'src/Warntexts_default.json'), 'utf8'));
  const settings = JSON.parse(readFileSync(join(root, 'src/settings.example.json'), 'utf8'));
  assert(!settings.deeplAPIKey, 'API-Schlüssel im Beispiel gefunden');
});
