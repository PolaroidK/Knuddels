// Strukturprüfung des Bereichs project/emulator im Knuddels-Monorepo. Der Repository-Stamm
// (README.md, AGENTS.md, agent-rules.json, .gitmodules) wird zentral geprüft und hier nicht bewertet.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { desktopBuildPaths } = require('./buildDesktop');

const source = path.resolve(__dirname, '..');
const paths = desktopBuildPaths(source);
const areaRoot = paths.areaRoot;
const repositoryRoot = paths.root;
const areaName = path.relative(repositoryRoot, areaRoot).replace(/\\/g, '/');
assert.equal(areaName, 'project/emulator', 'Der Emulator muss unter project/emulator liegen.');

// Versionierte und zur Versionierung vorgesehene (nicht ignorierte) Dateien, bereichsrelativ.
// git ls-files liefert bereichsrelative Pfade nur bei Aufruf in der Bereichswurzel.
const tracked = new Set(execFileSync('git', ['-C', areaRoot, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', windowsHide: true })
    .split('\0').filter(Boolean).map(file => file.replace(/\\/g, '/')));
assert(tracked.size > 0, 'git ls-files liefert keine Dateien für die Bereichswurzel.');
assert(!tracked.has('.git') && ![...tracked].some(file => file.startsWith('.git/')), 'Die Bereichswurzel darf kein eigenes Git-Repository sein.');

const OUTPUT_FOLDERS = new Set(['node_modules', 'build', 'dist', 'release', 'desktop-package', 'data', 'reports', 'win-unpacked']);
const files = [];
function visit(directory) {
    for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
        const absolute = path.join(directory, item.name);
        const relative = path.relative(areaRoot, absolute).replace(/\\/g, '/');
        assert(!item.isSymbolicLink(), 'Unerwartete Verknüpfung: ' + relative);
        assert(!/^readme(?:\.|$)/i.test(item.name), 'README-Dateien gehören nur in den Repository-Stamm: ' + relative);
        assert(!/^AGENTS(?:\.override)?\.md$/i.test(item.name), 'AGENTS-Dateien gehören nur in den Repository-Stamm: ' + relative);
        assert(!/^agents?-rules\.json$/i.test(item.name), 'Regeldateien gehören nur in den Repository-Stamm: ' + relative);
        assert(item.name !== '.github', 'Workflows liegen nur unter .github/workflows/ im Repository-Stamm: ' + relative);
        if (item.isDirectory()) {
            if (OUTPUT_FOLDERS.has(item.name)) {
                // Werkzeugeigene Ausgabeorte dürfen nur ignoriert existieren; nichts darin ist versioniert.
                assert(![...tracked].some(file => file.startsWith(relative + '/')), 'Ausgaben gehören nach build/emulator/, nicht in den Bereich: ' + relative);
                continue;
            }
            visit(absolute);
        } else files.push(absolute);
    }
}
visit(areaRoot);

// Erlaubte Einträge der Bereichswurzel; keine versionierte dist/ (der Emulator hat keinen dist-Vertrag).
// Wurzelkatalog (file_catalog.product_root); Emulator/ ist der Komponentenordner der Laufzeit.
const allowedRootEntries = new Set(['UEBERBLICK.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'licenses',
    'docs', 'assets', 'tools', 'Emulator', 'installer', 'Directory.Build.props', 'global.json', '.gitignore']);
for (const entry of fs.readdirSync(areaRoot)) {
    assert(allowedRootEntries.has(entry), 'Unerlaubter Eintrag in der Bereichswurzel: ' + entry);
}
assert(!fs.existsSync(path.join(areaRoot, 'dist')), 'Der Emulator besitzt keine versionierte dist/; Installer sind Release-Assets.');

// Bereichseigene Pflichtdateien.
for (const required of ['UEBERBLICK.md', 'CHANGELOG.md', 'THIRD_PARTY_NOTICES.md', 'Emulator/server.js', 'Emulator/package.json',
    'Emulator/package-lock.json', 'Emulator/emulator.apps.json', 'docs/LAUFZEIT.md',
    'docs/KOMPATIBILITAET.md', 'docs/FAEHIGKEITEN.md', 'docs/ENTWICKLUNG.md', 'docs/BEDIENUNG.md',
    'docs/VORSCHAU.md', 'tools/audit-dependencies.mjs', 'tools/Publish-GitHubRelease.ps1', 'Directory.Build.props',
    'installer/K-UserAppEmulator.Installer.wixproj', 'installer/Package.wxs']) {
    assert(tracked.has(required), 'Pflichtdatei fehlt oder ist nicht versioniert: ' + required);
}

// Relative Verweise in Markdown: Ziel existiert; in UEBERBLICK.md zusätzlich versioniert.
for (const file of files.filter(file => /\.md$/i.test(file))) {
    const relativeFile = path.relative(areaRoot, file).replace(/\\/g, '/');
    for (const match of fs.readFileSync(file, 'utf8').matchAll(/!?\[[^\]]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
        const target = match[1].split('#')[0];
        if (!target || /^[a-z]+:/i.test(target)) continue;
        const resolved = path.resolve(path.dirname(file), decodeURIComponent(target));
        assert(fs.existsSync(resolved), 'Defekter Verweis in ' + relativeFile + ': ' + target);
        if (relativeFile === 'UEBERBLICK.md') {
            const relativeTarget = path.relative(areaRoot, resolved).replace(/\\/g, '/');
            const rootReadme = resolved === path.join(repositoryRoot, 'README.md') && target === '../../README.md';
            const rootReadmeListed = rootReadme && execFileSync('git', ['-C', repositoryRoot, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'README.md'], { encoding: 'utf8', windowsHide: true }).split('\0').includes('README.md');
            assert(rootReadmeListed || tracked.has(relativeTarget) || [...tracked].some(entry => entry.startsWith(relativeTarget + '/')), 'Linkziel in UEBERBLICK.md ist nicht versioniert: ' + target);
        }
    }
}

// Ausgaben nur unter build/emulator/ im Repository-Stamm; Paketkonfiguration und Buildstarter stimmen überein.
const metadata = require('../package.json');
assert.equal(path.resolve(source, metadata.build.directories.output), paths.output, 'package.json build.directories.output muss auf build/emulator/desktop-package zeigen.');
assert.equal(paths.output, path.join(repositoryRoot, 'build', 'emulator', 'desktop-package'));
for (const script of Object.values(metadata.scripts)) assert(!/consumer|delivery|submodule/i.test(script), 'Verteilskript entfernt: ' + script);

// Registrierte Apps verwenden die jeweiligen Appstände im Repository.
const registry = JSON.parse(fs.readFileSync(path.join(source, 'emulator.apps.json'), 'utf8'));
const expectedApps = { 'hall-of-games': 'hall-of-games', 'michasecke': 'michasecke', 'onlymen': 'only-men' };
for (const app of registry.apps) {
    const resolved = path.resolve(source, app.path);
    const expected = app.alias === 'mischwerk' ? path.join(repositoryRoot, 'project', 'mischwerk', 'userapp', 'app') :
        expectedApps[app.alias] && path.join(repositoryRoot, 'build', expectedApps[app.alias], 'dist');
    assert(expected, 'Unbekannte vorregistrierte App: ' + app.alias);
    assert.equal(resolved, expected, 'Ungültiger Apppfad: ' + app.alias);
}
assert.equal(registry.apps.length, 4, 'Genau vier UserApps sind vorregistriert.');

// Version: genau eine maßgebliche Stelle (<Version> in Directory.Build.props); package.json führt sie für Anzeige
// (displayVersion), Dateieigenschaften der EXE (build.buildVersion) und npm (version, dreiteilig).
const props = fs.readFileSync(path.join(areaRoot, 'Directory.Build.props'), 'utf8');
const property = name => {
    const values = [...props.matchAll(new RegExp('<' + name + '>([^<]*)</' + name + '>', 'g'))].map(match => match[1]);
    assert.equal(values.length, 1, 'Directory.Build.props braucht genau eine Eigenschaft <' + name + '>.');
    return values[0];
};
const version = property('Version');
assert.match(version, /^\d+\.\d+$/);
assert.equal(metadata.displayVersion, version, 'displayVersion in package.json muss <Version> aus Directory.Build.props entsprechen.');
assert.equal(metadata.build.buildVersion, version);
assert.equal(metadata.version, version + '.0');
assert.equal(property('Product'), 'K-UserAppEmulator');
assert.equal(metadata.build.productName, property('Product'));
assert.equal(property('ReleaseAsset'), 'K-UserAppEmulator-$(Version).msi');
assert.deepEqual(fs.readdirSync(path.join(areaRoot, 'installer')).filter(name => name.endsWith('.wixproj')),
    ['K-UserAppEmulator.Installer.wixproj'], 'Genau ein WiX-Projekt baut den Installer.');
console.log('Bereichsstruktur project/emulator, Verweise, Ausgabeorte, App-Registry und Version geprüft.');
