'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { areaRoot, buildRoot, distRoot } = require('../../tools/testing/paths.cjs').areaPaths('michasecke');
const { emulatorRoot } = require('../../tools/userapp-paths.cjs');

// Gemeinsame Emulator-Laufzeit des Bereichs emulator; kein Submodul, keine Kopie.
const emulatorServer = path.join(emulatorRoot, 'server.js');
if (!fs.existsSync(emulatorServer)) {
  console.error(`Emulator-Laufzeit fehlt: ${emulatorServer}. Erwartet wird project/emulator/Emulator im Repository-Stamm.`);
  process.exit(1);
}
const dataDirectory = path.join(buildRoot, 'emulator-data');
fs.mkdirSync(dataDirectory, { recursive: true });

const result = spawnSync(process.execPath, [emulatorServer, distRoot], {
  cwd: areaRoot,
  env: Object.assign({}, process.env, { EMULATOR_RUNTIME_DATA_ROOT: dataDirectory }),
  stdio: 'inherit'
});

if (result.error) throw result.error;
process.exitCode = result.status === null ? 1 : result.status;
