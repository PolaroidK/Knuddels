const TOOLS = require('node:path').resolve(__dirname, '../..');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { validateReleaseConfig, checkFile } = require('../../check-android-release-config.cjs');
const fixture = () => ({ project_info: { project_id: 'radio-mischwerk', project_number: '164723186428' },
  client: [{ client_info: { android_client_info: { package_name: 'de.solvex.radiomischwerk' },
    mobilesdk_app_id: '1:164723186428:app:20f47a9c1389a032c35579' },
    api_key: [{ current_key: 'synthetic-client-key' }] }] });

test('Radio-Konfiguration wird akzeptiert, zusätzliche fremde Clients ändern die Auswahl nicht', () => {
  const config = fixture();
  config.client.push({ client_info: { android_client_info: { package_name: 'example.other' } } });
  assert.doesNotThrow(() => validateReleaseConfig(config));
});
for (const [name, change] of [
  ['falsches Projekt', c => { c.project_info.project_id = 'anderes-projekt'; }],
  ['falsche Projektnummer', c => { c.project_info.project_number = '123'; }],
  ['fehlende Projektangaben', c => { delete c.project_info; }],
  ['fehlende Clients', c => { delete c.client; }],
  ['falsches Paket', c => { c.client[0].client_info.android_client_info.package_name = 'example.other'; }],
  ['falsche App-Kennung', c => { c.client[0].client_info.mobilesdk_app_id = 'andere-app'; }],
  ['doppelte Paketzuordnung', c => { c.client.push(structuredClone(c.client[0])); }],
  ['fehlender Clientschlüssel', c => { delete c.client[0].api_key; }],
  ['leerer Clientschlüssel', c => { c.client[0].api_key[0].current_key = ' '; }],
]) test(name + ' verhindert einen unvollständigen Release', () => {
  const config = fixture(); change(config);
  assert.throws(() => validateReleaseConfig(config));
});

test('Fehlende Datei, beschädigtes JSON und falscher Inhalt schlagen ohne Werteleck fehl', () => {
  const base = path.resolve(TOOLS, '../../../build/android-radio/release-preparation/config-tests');
  fs.mkdirSync(base, { recursive: true });
  const directory = fs.mkdtempSync(path.join(base, 'case-'));
  const file = path.join(directory, 'google-services.json');
  try {
    assert.throws(() => checkFile(file));
    fs.writeFileSync(file, '{"DO_NOT_PRINT_CONFIG_VALUE":"unvollständig');
    const child = spawnSync(process.execPath, [path.join(TOOLS, 'check-android-release-config.cjs'), file], { encoding: 'utf8' });
    assert.equal(child.status, 1);
    assert.doesNotMatch(child.stdout + child.stderr, /DO_NOT_PRINT_CONFIG_VALUE/);
    fs.writeFileSync(file, JSON.stringify({}));
    assert.throws(() => checkFile(file));
    fs.writeFileSync(file, '\uFEFF' + JSON.stringify(fixture()));
    assert.doesNotThrow(() => checkFile(file));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
