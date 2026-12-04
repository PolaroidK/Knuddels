const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const path = require('node:path');
const { removePath } = require('../runtime/removePath');
const { desktopBuildPaths } = require('../runtime/buildDesktop');

test('Bereinigung löscht Dateien und Verzeichnisse direkt, schützt Wurzel, Nachbarn und Links', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-remove-'));
    try {
        assert.throws(() => removePath(root, { root }), /außerhalb/);
        assert.throws(() => removePath(root + '-fremd', { root }), /außerhalb/);
        const folder = path.join(root, 'Prüfung mit Leerzeichen');
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, 'probe.txt'), 'synthetisch');
        const linked = path.join(root, 'verknuepft');
        fs.symlinkSync(folder, linked, process.platform === 'win32' ? 'junction' : 'dir');
        assert.throws(() => removePath(path.join(linked, 'probe.txt'), { root }), /Verknüpfungen/);
        fs.unlinkSync(linked);
        removePath(path.join(folder, 'probe.txt'), { root });
        assert.equal(fs.existsSync(path.join(folder, 'probe.txt')), false);
        removePath(folder, { root });
        assert.equal(fs.existsSync(folder), false);
    } finally { removePath(root); }
});

test('Windows-Paketierung schreibt ausschließlich unter build/emulator des Repository-Stamms', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-build-guard-'));
    try {
        const source = path.join(root, 'project', 'emulator', 'Emulator');
        fs.mkdirSync(source, { recursive: true });
        const paths = desktopBuildPaths(source);
        assert.equal(paths.buildRoot, path.join(root, 'build', 'emulator'));
        assert.equal(paths.output, path.join(root, 'build', 'emulator', 'desktop-package'));
        assert.equal(paths.areaRoot, path.join(root, 'project', 'emulator'));
        assert.throws(() => desktopBuildPaths(path.join(root, 'project', 'tools', 'emulator')), /ausschließlich aus/);
        assert.equal(fs.existsSync(path.join(root, 'dist')), false);
        assert.equal(fs.existsSync(path.join(root, 'project', 'emulator', 'dist')), false);
    } finally { removePath(root); }
});

const areaRoot = path.join(__dirname, '..', '..');
const read = relative => fs.readFileSync(path.join(areaRoot, relative), 'utf8');
const APP_ID = 'de.solvex.userappemulator';
const UPGRADE_CODE = '5BE753FE-7AE1-4C63-BF66-74093B216F2F';
// Installations-GUID des früheren electron-builder/NSIS-Setups (bis Version 1.1); unter ihr steht dessen Uninstall-Eintrag.
const LEGACY_INSTALL_GUID = 'cbd4eef0-b369-5c3b-ae37-6ac22f50c2ad';

test('Genau ein WiX-Projekt baut die MSI, kein NSIS-Bestand', () => {
    const { build } = require('../package.json');
    const projects = fs.readdirSync(path.join(areaRoot, 'installer')).filter(name => name.endsWith('.wixproj'));
    assert.deepEqual(projects, ['K-UserAppEmulator.Installer.wixproj']);
    const wixproj = read('installer/' + projects[0]);
    assert.match(wixproj, /^<Project Sdk="WixToolset\.Sdk\/6\.0\.2">/);
    assert.match(wixproj, /<Exec Command="node runtime\/buildDesktop\.js" WorkingDirectory="\$\(EmulatorDir\)" \/>/);
    assert.equal(build.nsis, undefined);
    assert.deepEqual(build.win.target, ['dir'], 'electron-builder packt nur das Programmverzeichnis; den Installer baut WiX');
    assert.equal(fs.existsSync(path.join(__dirname, '..', 'assets', 'installer.nsh')), false);
});

test('Versionsstelle, Produkt und Auslieferungsname stehen in Directory.Build.props', () => {
    const metadata = require('../package.json');
    const props = read('Directory.Build.props');
    const property = name => {
        const matches = [...props.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, 'g'))];
        assert.equal(matches.length, 1, `Directory.Build.props braucht genau eine Eigenschaft <${name}>`);
        return matches[0][1];
    };
    assert.equal(property('Version'), metadata.displayVersion);
    assert.equal(metadata.build.buildVersion, metadata.displayVersion);
    assert.equal(metadata.version, metadata.displayVersion + '.0');
    assert.equal(property('Company'), 'Solvex');
    assert.equal(property('Product'), 'K-UserAppEmulator');
    assert.equal(property('Product'), metadata.build.productName);
    assert.equal(property('ReleaseAsset'), 'K-UserAppEmulator-$(Version).msi');
});

test('App-ID, UpgradeCode, Hersteller und fester Installationsort für alle Benutzer', () => {
    const metadata = require('../package.json');
    const wxs = read('installer/Package.wxs');
    assert.equal(metadata.build.appId, APP_ID);
    // Das gepackte package.json verliert den build-Abschnitt; das Programm liest die Kennung deshalb aus dem Code.
    assert.equal(require('../runtime/desktopDataLocation').DATA_DIRECTORY_NAME, APP_ID);
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8'), /packageMetadata\.build\b/);
    assert.equal(metadata.author, 'Solvex', 'Hersteller (Publisher, CompanyName) ist Solvex.');
    assert.match(wxs, new RegExp(`UpgradeCode="${UPGRADE_CODE}"`));
    assert.match(wxs, /Manufacturer="\$\(var\.Manufacturer\)"/);
    assert.match(wxs, /Scope="perMachine"/);
    assert.match(wxs, /<MajorUpgrade /);
    assert.match(wxs, /<StandardDirectory Id="ProgramFiles64Folder">\s*<Directory Id="SOLVEXFOLDER" Name="Solvex">\s*<Directory Id="INSTALLFOLDER" Name="K-UserAppEmulator"/);
    for (const shortcut of ['StartMenuShortcut', 'DesktopShortcut']) {
        const element = new RegExp(`<Shortcut Id="${shortcut}"[^>]*Icon="AppIcon\\.ico"[^>]*>\\s*<ShortcutProperty Key="System\\.AppUserModel\\.ID" Value="${APP_ID.replace(/\./g, '\\.')}" />`);
        assert.match(wxs, element, shortcut);
    }
    assert.doesNotMatch(wxs, /<RemoveFolder|<RemoveFile|LocalAppDataFolder|AppDataFolder/, 'Die MSI fasst Programmdaten nicht an');
});

test('Die frühere NSIS-Installation wird vor dem Kopieren still über ihren Uninstall-Eintrag entfernt', () => {
    // electron-builder leitete die GUID ohne feste Vorgabe als UUIDv5 aus der früheren App-ID ab.
    const namespace = Buffer.from('50e065bc-3134-11e6-9bab-38c9862bdaf3'.replaceAll('-', ''), 'hex');
    const hash = crypto.createHash('sha1').update(namespace).update('de.knuddels.userapp-emulator').digest().subarray(0, 16);
    hash[6] = (hash[6] & 0x0f) | 0x50;
    hash[8] = (hash[8] & 0x3f) | 0x80;
    assert.equal(hash.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'), LEGACY_INSTALL_GUID);
    const wxs = read('installer/Package.wxs');
    const key = `Software\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Uninstall\\\\${LEGACY_INSTALL_GUID}`;
    for (const [hive, bitness] of [['HKLM', 'always64'], ['HKLM', 'always32'], ['HKCU', null]]) {
        const search = new RegExp(`<RegistrySearch Root="${hive}" Key="${key}" Name="QuietUninstallString" Type="raw"${bitness ? ` Bitness="${bitness}"` : ''} />`);
        assert.match(wxs, search, `${hive} ${bitness || ''}`);
    }
    assert.match(wxs, new RegExp(`<Property Id="OLDSETUPKEY" Value="HKLM\\\\${key}" />`));
    assert.match(wxs, new RegExp(`<Property Id="OLDUSERSETUPKEY" Value="HKCU\\\\${key}" />`));
    assert.match(wxs, /<CustomAction Id="RemoveOldSetup"[^>]*Execute="deferred" Impersonate="no" Return="ignore"/);
    assert.match(wxs, /<CustomAction Id="RemoveOldUserSetup"[^>]*Execute="deferred" Impersonate="yes" Return="ignore"/);
    // Das NSIS-Deinstallationsprogramm kehrt sofort zurück; gewartet wird, bis sein Eintrag verschwunden ist.
    assert.match(wxs, /\[OLDSETUPUNINSTALL\]&amp;for \/l %i in \(1,1,120\) do @\(\(reg query &quot;\[OLDSETUPKEY\]&quot;/);
    assert.match(wxs, /\[OLDUSERSETUPUNINSTALL\]&amp;for \/l %i in \(1,1,120\) do @\(\(reg query &quot;\[OLDUSERSETUPKEY\]&quot;/);
    assert.match(wxs, /<Custom Action="RemoveOldSetup" After="InstallInitialize" Condition="OLDSETUPUNINSTALL AND NOT REMOVE" \/>/);
    assert.match(wxs, /<Custom Action="RemoveOldUserSetup" After="RemoveOldSetup" Condition="OLDUSERSETUPUNINSTALL AND NOT REMOVE" \/>/);
});
