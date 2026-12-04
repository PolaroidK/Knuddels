const { spawn } = require('child_process');
const path = require('path');
const { loadAppRegistry, findRegisteredApp } = require('./emulatorApps');

const registry = loadAppRegistry();
const requested = process.argv[2] || process.env.EMULATOR_APP || 'hall-of-games';
const appEntry = findRegisteredApp(registry, requested);
if (!appEntry) {
    console.error('Unbekannte App: ' + requested);
    console.error('Verfügbare Apps: ' + registry.apps.map(function(entry) { return entry.alias; }).join(', '));
    process.exit(1);
}

const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js'), appEntry.alias], {
    stdio: 'inherit', env: process.env
});
child.on('exit', function(code) { process.exitCode = code || 0; });
