const { removePath } = require('../runtime/removePath');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { loadAppRegistry, findRegisteredApp, getUserRegistryPath, loadUserApps, saveUserApps, mergeAppRegistries } = require('../runtime/emulatorApps');

const temporaryApp = fs.mkdtempSync(path.join(os.tmpdir(), 'emulator-app-fixture-'));
fs.writeFileSync(path.join(temporaryApp, 'main.js'), 'var App = {};');
const registryFile = path.join(temporaryApp, 'apps.json');
fs.writeFileSync(registryFile, JSON.stringify({ schemaVersion: 1, apps: [
    { name: 'Fixture', alias: 'fixture', aliases: ['test-app'], path: '.', port: 3198 }
] }));
const registry = loadAppRegistry(registryFile);
const fixture = findRegisteredApp(registry, 'test-app');
assert(fixture);
assert.strictEqual(fixture.path, temporaryApp);
assert(fs.existsSync(path.join(fixture.path, 'main.js')));
const builtIn = loadAppRegistry(path.join(__dirname, '..', 'emulator.apps.json'));
const onlyMen = findRegisteredApp(builtIn, 'only-men');
assert(onlyMen && onlyMen.alias === 'onlymen' && onlyMen.port === 3104);
// Die eingebauten Einträge zeigen auf die gebauten UserApps im Monorepo.
const buildRoot = path.resolve(__dirname, '..', '..', '..', '..', '..', 'build');
for (const [alias, area] of [['hall-of-games', 'hall-of-games'], ['michasecke', 'michasecke'], ['onlymen', 'only-men']]) {
    assert.strictEqual(findRegisteredApp(builtIn, alias).path, path.join(buildRoot, area, 'dist'), 'Die App ' + alias + ' muss über den relativen Pfad erreichbar sein.');
}
assert.strictEqual(findRegisteredApp(builtIn, 'mischwerk').path, path.resolve(__dirname, '../../../../mischwerk/project/userapp/app'));
assert.strictEqual(builtIn.apps.length, 4, 'Die vier im Monorepo gepflegten UserApps sind eingebaut.');

const temporaryLocalAppData = fs.mkdtempSync(path.join(os.tmpdir(), 'knuddels-emulator-registry-'));
const userRegistryPath = getUserRegistryPath(temporaryLocalAppData);
saveUserApps(userRegistryPath, [{ name: 'Zusatz-App', alias: 'zusatz-app', path: fixture.path, port: 3199 }]);
const merged = mergeAppRegistries(registry, loadUserApps(userRegistryPath));
assert.strictEqual(findRegisteredApp(merged, 'zusatz-app').builtIn, false, 'Registrierte Zusatz-Apps müssen als benutzerdefiniert markiert sein.');
removePath(temporaryLocalAppData, { recursive: true, force: true });
removePath(temporaryApp, { recursive: true, force: true });
console.log('App registry tests passed.');
