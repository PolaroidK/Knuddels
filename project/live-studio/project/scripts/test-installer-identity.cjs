'use strict';
// Hält die Installationsidentität fest: Die GUID bestimmt Registry-Schlüssel,
// Update und Deinstallation; die appId nur die AppUserModelID der Verknüpfungen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const root = path.resolve(__dirname, '..');
const { build } = require('../package.json');
const APP_ID = 'de.solvex.livestudio';
const PREVIOUS_APP_ID = 'de.berlinalexk93.mischwerk';
const INSTALL_GUID = '06e1bc87-d9f8-5fb7-9d27-0682499685f5';

test('appId und Installations-GUID sind ausdrücklich festgelegt', () => {
  assert.equal(build.appId, APP_ID);
  assert.equal(build.win.appId, undefined, 'Eine plattformeigene appId würde die festgelegte ersetzen');
  assert.equal(build.nsis.guid, INSTALL_GUID);
});

test('Die feste GUID entspricht der bisher aus der früheren appId abgeleiteten', () => {
  const builderRequire = createRequire(require.resolve('app-builder-lib/package.json'));
  const source = fs.readFileSync(builderRequire.resolve('app-builder-lib/out/targets/nsis/NsisTarget.js'), 'utf8');
  const namespace = /ELECTRON_BUILDER_NS_UUID = builder_util_runtime_1\.UUID\.parse\("([0-9a-f-]{36})"\)/.exec(source);
  assert.ok(namespace, 'Namensraum der GUID-Ableitung nicht gefunden');
  assert.ok(source.includes('options.guid || builder_util_runtime_1.UUID.v5(appInfo.id, ELECTRON_BUILDER_NS_UUID)'), 'electron-builder wertet nsis.guid anders aus');
  const { UUID } = builderRequire('builder-util-runtime');
  const derive = id => UUID.v5(id, UUID.parse(namespace[1]));
  assert.equal(derive(PREVIOUS_APP_ID), INSTALL_GUID);
  assert.notEqual(derive(APP_ID), INSTALL_GUID, 'Ohne nsis.guid ginge die bisherige Identität verloren');
});

test('Installationsort und Profilpfad bleiben unabhängig von der appId', () => {
  assert.match(fs.readFileSync(path.join(root, build.nsis.include), 'utf8'), /StrCpy \$INSTDIR "\$PROGRAMFILES64\\MischWerk"/);
  for (const link of ['newStartMenuLink', 'newDesktopLink'])
    assert.ok(fs.readFileSync(path.join(root, build.nsis.include), 'utf8').includes('WinShell::SetLnkAUMI "$' + link + '" "${APP_ID}"'), link);
  assert.equal(build.productName, 'MischWerk Live Studio');
  assert.equal(build.nsis.perMachine, true);
  assert.equal(build.nsis.deleteAppDataOnUninstall, false);
  assert.match(fs.readFileSync(path.join(root, 'src/main-shell.js'), 'utf8'), /app\.setPath\("userData", path\.join\(app\.getPath\("appData"\), "mischwerk"\)\)/);
});
