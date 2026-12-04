'use strict';

// check:structure von Michasecke: gemeinsame Strukturprüfung der Bereichswurzel (project/tools/check-area-structure.cjs)
// mit den Pflichtpfaden der Schichten; danach prüft audit-architecture.js Schichten, Verdrahtung, Zyklen und Clientregeln.
const { checkAreaStructure, reportAreaStructure } = require('../../tools/check-area-structure.cjs');

const findings = checkAreaStructure('michasecke', {
  allowedRoot: ['UEBERBLICK.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'licenses', '.gitignore', 'package.json',
    'package-lock.json', 'testplan.json', 'config', 'src', 'tests', 'tools', 'docs', 'node_modules'],
  required: ['UEBERBLICK.md', 'src/backend/application/use-cases', 'src/backend/application/services', 'src/backend/composition',
    'src/backend/controllers', 'src/backend/domain', 'src/backend/infrastructure', 'src/backend/projections',
    'src/backend/repositories', 'src/backend/transport', 'src/client', 'tests', 'tools', 'docs', 'config/app.config'],
  userapp: { submodules: true },
  requireTracked: true,
});
reportAreaStructure('michasecke', findings);
if (!findings.length) require('./audit-architecture');
