'use strict';

const path = require('path');

// Bereichswurzel project/michasecke im Monorepo; die innere project/-Ebene ist eine
// dokumentierte vorübergehende Abweichung (Arbeitsverzeichnis project/michasecke/project).
const areaName = 'michasecke';
const areaRoot = path.resolve(__dirname, '..', '..');
const repositoryRoot = path.resolve(areaRoot, '..', '..');
const projectRoot = path.join(areaRoot, 'project');
const backendSource = path.join(projectRoot, 'src', 'backend');
const clientSource = path.join(projectRoot, 'src', 'client');
// Temporäre Ausgaben liegen ausschließlich unter build/<bereich>/ im Repository-Stamm,
// gebildet relativ zu diesem Skript und nie relativ zum Aufrufverzeichnis.
const buildRoot = path.join(repositoryRoot, 'build', areaName);
const distRoot = path.join(buildRoot, 'dist');
// Gemeinsame Bezüge: Emulator-Laufzeit, Knuddels-Signaturreferenzen und Knuddels-API-Submodule.
const emulatorRoot = path.join(repositoryRoot, 'project', 'emulator', 'project', 'Emulator');
const apiSubmoduleRoot = path.join(repositoryRoot, 'project', 'api');
const apiReferenceRoot = path.join(apiSubmoduleRoot, 'referenz');
const apiReferenceFiles = ['knuddels-userapp-backend-api.js', 'knuddels-webapp-frontend-api.js'];

function runtimeToSource(runtimePath) {
  const normalized = runtimePath.replace(/\\/g, '/');
  if (normalized === 'main.js') return path.join(backendSource, 'main.js');
  if (normalized === 'config.js') return path.join(backendSource, 'config.js');
  if (normalized === 'app.config') return path.join(projectRoot, 'config', 'app.config');
  if (normalized === 'server/foundation-module-manifest.js') {
    return path.join(backendSource, 'composition', 'foundation-module-manifest.js');
  }
  if (normalized === 'server/application-module-manifest.js') {
    return path.join(backendSource, 'composition', 'application-module-manifest.js');
  }
  if (normalized.startsWith('server/use-cases/')) {
    return path.join(backendSource, 'application', 'use-cases', normalized.slice('server/use-cases/'.length));
  }
  if (normalized.startsWith('server/services/')) {
    return path.join(backendSource, 'application', 'services', normalized.slice('server/services/'.length));
  }
  if (normalized.startsWith('server/')) {
    return path.join(backendSource, normalized.slice('server/'.length));
  }
  if (normalized.startsWith('www/')) {
    return path.join(clientSource, normalized.slice('www/'.length));
  }
  throw new Error(`Unbekannter Laufzeitpfad: ${runtimePath}`);
}

module.exports = {
  apiReferenceFiles,
  apiReferenceRoot,
  apiSubmoduleRoot,
  areaName,
  areaRoot,
  backendSource,
  buildRoot,
  clientSource,
  distRoot,
  emulatorRoot,
  projectRoot,
  repositoryRoot,
  runtimeToSource
};
