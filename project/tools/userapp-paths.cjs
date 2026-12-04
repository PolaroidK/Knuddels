'use strict';
// Gemeinsame Bezüge der UserApp-Bereiche: Emulator-Laufzeit (verantwortet vom Bereich emulator) und die
// unveränderten Knuddels-Referenzen unter project/extern/. Die Orte selbst führt der Baustein npm-tests
// (project/tools/testing/paths.cjs, repositoryPaths); hier kommen nur die UserApp-eigenen Submodule hinzu.
const path = require('node:path');
const { REPOSITORY_ROOT, repositoryPaths } = require('./testing/paths.cjs');

function userappPaths(root = REPOSITORY_ROOT) {
  const shared = repositoryPaths({ root });
  return {
    ...shared,
    userAppsRoot: path.join(shared.externRoot, 'UserApps'),
    userAppsWikiRoot: path.join(shared.externRoot, 'UserApps.wiki'),
  };
}

module.exports = { userappPaths, ...userappPaths() };
