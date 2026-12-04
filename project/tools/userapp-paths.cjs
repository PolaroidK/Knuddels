'use strict';
// Gemeinsame Bezüge der UserApp-Bereiche: Emulator-Laufzeit (verantwortet vom Bereich emulator) und die
// unveränderten Knuddels-Referenzen unter project/extern/. Der Baustein npm-tests (project/tools/testing/paths.cjs)
// führt dafür noch die Orte vor der Abflachung (emulatorRoot, apiRoot, apiReferenceRoot); bis zu seiner
// Korrektur im führenden Repository lesen die UserApps diese Orte hier.
const path = require('node:path');

const REPOSITORY_ROOT = path.resolve(__dirname, '..', '..');

function userappPaths(root = REPOSITORY_ROOT) {
  const repositoryRoot = path.resolve(root);
  const externRoot = path.join(repositoryRoot, 'project', 'extern');
  return {
    emulatorRoot: path.join(repositoryRoot, 'project', 'emulator', 'Emulator'),
    externRoot,
    apiReferenceRoot: path.join(externRoot, 'referenz'),
    userAppsRoot: path.join(externRoot, 'UserApps'),
    userAppsWikiRoot: path.join(externRoot, 'UserApps.wiki'),
  };
}

module.exports = { userappPaths, ...userappPaths() };
