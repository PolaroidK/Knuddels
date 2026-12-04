const assert = require('assert');
const fs = require('fs');
const path = require('path');

const emulatorRoot = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(emulatorRoot, 'server.js'), 'utf8');
const launcher = fs.readFileSync(path.join(emulatorRoot, 'launcher', 'Run-Emulator.ps1'), 'utf8');

assert.ok(server.includes('Browserstart: deaktiviert'), 'Der Server muss den deaktivierten Browserstart ausweisen.');
assert.ok(!/child_process|chrome\.exe|msedge\.exe|xdg-open|cmd'.*start/i.test(server), 'Der Emulator darf keinen Systembrowser starten.');
assert.ok(launcher.includes("$env:EMULATOR_NO_BROWSER = '1'"), 'Der Launcher muss den browserlosen Modus explizit setzen.');

console.log('External-browser launch guard passed.');
