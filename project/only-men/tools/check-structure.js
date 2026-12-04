// check:structure von OnlyMen: gemeinsame Strukturprüfung der Bereichswurzel (project/tools/check-area-structure.cjs)
// mit den Pflichtdateien dieses Bereichs. Stammdateien, Workflows und Pins prüft die Stammprüfung.
const { checkAreaStructure, reportAreaStructure } = require('../../tools/check-area-structure.cjs');

reportAreaStructure('only-men', checkAreaStructure('only-men', {
  allowedRoot: ['UEBERBLICK.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'licenses', 'testplan.json', '.gitignore',
    '.local', 'assets', 'docs', 'src', 'tests', 'tools', 'package.json', 'package-lock.json', 'node_modules'],
  required: ['UEBERBLICK.md', 'docs/screenshots/onlymen-entdecken-beispieldaten.png', 'docs/VORSCHAU.md', 'tools/capture-preview.js',
    'src/backend/main.js', 'src/client/only-men.html', 'tools/build-dist.js', 'package.json', 'package-lock.json'],
  allowedIgnored: ['node_modules/', '.local/'],
  userapp: { submodules: true },
}));
