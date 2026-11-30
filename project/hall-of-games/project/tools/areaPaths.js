// Feste Ablageorte des Bereichs hall-of-games im Knuddels-Monorepo.
// Alle Pfade werden relativ zu dieser Datei gebildet, nie relativ zum Aufrufverzeichnis.
const path = require('node:path');

const AREA_NAME = 'hall-of-games';
// Bereichswurzel project/hall-of-games (mit der vorübergehenden inneren project/-Ebene).
const AREA_ROOT = path.resolve(__dirname, '..', '..');
const REPOSITORY_ROOT = path.resolve(AREA_ROOT, '..', '..');
// Temporäre Ausgaben liegen ausschließlich unter build/hall-of-games/ im Repository-Stamm.
const BUILD_ROOT = path.join(REPOSITORY_ROOT, 'build', AREA_NAME);
// Gemeinsame Emulator-Laufzeit des Bereichs emulator; kein Submodul, keine Kopie.
const EMULATOR_ROOT = path.join(REPOSITORY_ROOT, 'project', 'emulator', 'project', 'Emulator');
// Knuddels-API-Referenzen als Submodule des Repository-Stamms.
const API_ROOT = path.join(REPOSITORY_ROOT, 'project', 'api');

module.exports = { AREA_NAME, AREA_ROOT, REPOSITORY_ROOT, BUILD_ROOT, EMULATOR_ROOT, API_ROOT };
