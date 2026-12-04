'use strict';

// check:dist: unabhängiger Neubau aus src/ über den gemeinsamen Ausgabevergleich der UserApps
// (project/tools/userapp-dist.cjs); beide Stände durchlaufen zusätzlich die Buildprüfung.
const { copyApplication } = require('./sync-upload');
const verifyBuild = require('./verify-build');
const { checkDist } = require('../../tools/userapp-dist.cjs');
const { areaRoot, distRoot } = require('../../tools/testing/paths.cjs').areaPaths('michasecke');

if (require.main === module) {
  try {
    verifyBuild(distRoot);
    const count = checkDist('michasecke', candidate => {
      copyApplication(areaRoot, candidate);
      verifyBuild(candidate);
    });
    console.log(`dist-Prüfung erfolgreich: ${count} Dateien, exakt reproduzierbar.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
