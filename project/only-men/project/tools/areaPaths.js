// Gemeinsame Pfade des Bereichs only-men im Knuddels-Monorepo. Alle Orte werden relativ zu dieser
// Datei gebildet, nie relativ zum Aufrufverzeichnis.
const path = require('node:path');

const AREA = path.resolve(__dirname, '..', '..');                  // project/only-men (Bereichswurzel)
const REPOSITORY = path.resolve(AREA, '..', '..');                  // Repository-Stamm
const BUILD = path.join(REPOSITORY, 'build', 'only-men');           // einzige temporäre Ausgabe des Bereichs
const DIST = path.join(BUILD, 'dist');                              // temporärer gebauter FTP-Stand
const EMULATOR = path.join(REPOSITORY, 'project', 'emulator', 'project', 'Emulator'); // gemeinsame Emulator-Laufzeit
const API = path.join(REPOSITORY, 'project', 'api', 'UserApps');    // offizielle Beispiele (Submodul)
const API_WIKI = path.join(REPOSITORY, 'project', 'api', 'UserApps.wiki'); // offizielles Wiki (Submodul)
const API_REFERENCE = path.join(REPOSITORY, 'project', 'api', 'referenz'); // gemeinsame Signaturreferenzen

module.exports = { AREA, REPOSITORY, BUILD, DIST, EMULATOR, API, API_WIKI, API_REFERENCE };
