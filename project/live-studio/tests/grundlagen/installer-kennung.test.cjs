'use strict';
// Hält die Installationsidentität fest: UpgradeCode und Produktdaten des WiX-Installers bestimmen Update und
// Deinstallation; die appId die AppUserModelID von Programm und Verknüpfungen. Die frühere NSIS-Installations-GUID
// bleibt als Uninstall-Schlüssel der Altinstallation festgeschrieben, damit die MSI sie still entfernt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, "../..");
const pkg = require('../../package.json');
const { build } = pkg;
const APP_ID = 'de.solvex.livestudio';
const UPGRADE_CODE = '40024D2C-D01D-4753-AECC-C2C9A2DE16D9';
const LEGACY_INSTALL_GUID = '06e1bc87-d9f8-5fb7-9d27-0682499685f5';
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const property = (xml, name) => {
  const matches = [...xml.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, 'g'))];
  assert.equal(matches.length, 1, `Directory.Build.props braucht genau eine Eigenschaft <${name}>`);
  return matches[0][1];
};
const props = read('Directory.Build.props');
const wxs = read('installer/Package.wxs');

test('Genau ein WiX-Projekt, kein NSIS-Bestand', () => {
  const projects = fs.readdirSync(path.join(root, 'installer')).filter(name => name.endsWith('.wixproj'));
  assert.deepEqual(projects, ['MischWerkLiveStudio.Installer.wixproj']);
  assert.match(read('installer/' + projects[0]), /^<Project Sdk="WixToolset\.Sdk\/6\.0\.2">/);
  assert.equal(build.nsis, undefined);
  assert.equal(build.win.target, 'dir', 'electron-builder packt nur das Programmverzeichnis; den Installer baut WiX');
  assert.ok(!fs.existsSync(path.join(root, 'installer/fixed-path.nsh')));
});

test('Versionsstelle, Produkt und Auslieferungsname stehen in Directory.Build.props', () => {
  assert.equal(property(props, 'Version'), pkg.version, 'Directory.Build.props und package.json nennen dieselbe Version');
  assert.equal(pkg.shortVersion, pkg.version);
  assert.equal(pkg.shortVersionWindows, pkg.version + '.0.0');
  assert.equal(property(props, 'Company'), 'Solvex');
  assert.equal(property(props, 'Product'), build.productName);
  assert.equal(property(props, 'ReleaseAsset'), 'MischWerk-Live-Studio-$(Version).msi');
});

test('appId, UpgradeCode und Hersteller sind ausdrücklich festgelegt', () => {
  assert.equal(build.appId, APP_ID);
  assert.equal(build.win.appId, undefined, 'Eine plattformeigene appId würde die festgelegte ersetzen');
  assert.equal(build.productName, 'MischWerk Live Studio');
  assert.equal(pkg.author, 'Solvex');
  assert.match(wxs, new RegExp(`UpgradeCode="${UPGRADE_CODE}"`));
  assert.match(wxs, /Manufacturer="\$\(var\.Manufacturer\)"/);
  assert.match(wxs, /Scope="perMachine"/);
  assert.match(wxs, /<MajorUpgrade /);
});

test('Fester Installationsort für alle Benutzer, Verknüpfungen mit der AppUserModelID der appId', () => {
  assert.match(wxs, /<StandardDirectory Id="ProgramFiles64Folder">\s*<Directory Id="SOLVEXFOLDER" Name="Solvex">\s*<Directory Id="INSTALLFOLDER" Name="\$\(var\.ProductName\)"/);
  for (const shortcut of ['StartMenuShortcut', 'DesktopShortcut']) {
    const element = new RegExp(`<Shortcut Id="${shortcut}"[^>]*>\\s*<ShortcutProperty Key="System\\.AppUserModel\\.ID" Value="${APP_ID.replace(/\./g, '\\.')}" />`);
    assert.match(wxs, element, shortcut);
  }
  assert.doesNotMatch(wxs, /<RemoveFolder|<RemoveFile|AppDataFolder/, 'Die MSI fasst Profildaten nicht an');
});

test('Die frühere NSIS-Installation wird vor dem Kopieren still über ihren Uninstall-Eintrag entfernt', () => {
  const key = `Software\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Uninstall\\\\${LEGACY_INSTALL_GUID}`;
  for (const [hive, bitness] of [['HKLM', 'always64'], ['HKLM', 'always32'], ['HKCU', null]]) {
    const search = new RegExp(`<RegistrySearch Root="${hive}" Key="${key}" Name="QuietUninstallString" Type="raw"${bitness ? ` Bitness="${bitness}"` : ''} />`);
    assert.match(wxs, search, `${hive} ${bitness || ''}`);
  }
  assert.match(wxs, /<CustomAction Id="RemoveOldSetup"[^>]*Execute="deferred" Impersonate="no" Return="ignore"/);
  assert.match(wxs, /<CustomAction Id="RemoveOldUserSetup"[^>]*Execute="deferred" Impersonate="yes" Return="ignore"/);
  // Das NSIS-Deinstallationsprogramm kehrt sofort zurück; gewartet wird, bis sein Eintrag verschwunden ist.
  assert.match(wxs, /\[OLDSETUPUNINSTALL\]&amp;for \/l %i in \(1,1,120\) do @\(\(reg query &quot;\[OLDSETUPKEY\]&quot;/);
  assert.match(wxs, /\[OLDUSERSETUPUNINSTALL\]&amp;for \/l %i in \(1,1,120\) do @\(\(reg query &quot;\[OLDUSERSETUPKEY\]&quot;/);
  assert.match(wxs, /<Custom Action="RemoveOldSetup" After="InstallInitialize" Condition="OLDSETUPUNINSTALL AND NOT REMOVE" \/>/);
  assert.match(wxs, /<Custom Action="RemoveOldUserSetup" After="RemoveOldSetup" Condition="OLDUSERSETUPUNINSTALL AND NOT REMOVE" \/>/);
});

test('Profilordner und AppUserModelID folgen der Kennung, der bisherige Ordner wird übernommen', () => {
  const shell = read('src/main-shell.js');
  assert.ok(shell.includes(`const APP_ID = "${APP_ID}";`));
  assert.match(shell, /const LEGACY_USER_DATA_NAME = "mischwerk";/);
  assert.match(shell, /legacyPath: path\.join\(appData, LEGACY_USER_DATA_NAME\),\s+targetPath: path\.join\(appData, APP_ID\),/);
  assert.match(shell, /app\.setAppUserModelId\?\.\(APP_ID\)/);
});
