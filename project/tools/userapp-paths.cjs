'use strict';
// Gemeinsame Bezüge der UserApp-Bereiche: Emulator-Laufzeit (verantwortet vom Bereich emulator) und die
// Knuddels-Signaturreferenzen unter project/extern/referenz/. Die Orte führt der Baustein npm-tests
// (project/tools/testing/paths.cjs, repositoryPaths).
const { REPOSITORY_ROOT, repositoryPaths } = require('./testing/paths.cjs');

function userappPaths(root = REPOSITORY_ROOT) {
  return repositoryPaths({ root });
}

module.exports = { userappPaths, ...userappPaths() };
