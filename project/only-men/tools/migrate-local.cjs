'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Übernimmt einen früheren lokalen Bestand ohne Löschen oder Überschreiben.
function migrateLocal(source, destination) {
  if (!fs.existsSync(source)) return false;
  if (fs.existsSync(destination)) return false;
  function validate(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error('Lokale OnlyMen-Daten enthalten eine Verknüpfung und werden nicht automatisch übernommen.');
      if (entry.isDirectory()) validate(path.join(directory, entry.name));
      else if (!entry.isFile()) throw new Error('Lokale OnlyMen-Daten enthalten einen nicht unterstützten Eintrag.');
    }
  }
  if (!fs.lstatSync(source).isDirectory() || fs.lstatSync(source).isSymbolicLink()) throw new Error('Ungültiger lokaler OnlyMen-Altbestand.');
  validate(source);
  const parent = path.dirname(destination);
  if (fs.existsSync(parent) && fs.lstatSync(parent).isSymbolicLink()) throw new Error('Der lokale Zielbereich ist eine Verknüpfung.');
  fs.mkdirSync(parent, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(parent, '.only-men-uebernahme-'));
  if (!path.resolve(temporary).startsWith(path.resolve(parent) + path.sep)) throw new Error('Ungültiger lokaler Übernahmepfad.');
  try {
    // Unter Linux meldet cpSync EEXIST, wenn das Ziel schon als Ordner existiert; deshalb in einen neuen Unterordner kopieren.
    const copy = path.join(temporary, 'daten');
    fs.cpSync(source, copy, { recursive: true, errorOnExist: true, force: false });
    if (fs.existsSync(destination)) throw new Error('Lokales OnlyMen-Ziel wurde zwischenzeitlich angelegt.');
    fs.renameSync(copy, destination);
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { recursive: true, force: true });
  }
  return true;
}

// Vor dem Emulatorstart (npm run emulator): früheren Bestand project/only-men/.local nach .local/only-men/ übernehmen.
if (require.main === module) {
  const area = path.resolve(__dirname, '..');
  migrateLocal(path.join(area, '.local'), path.resolve(area, '..', '..', '.local', 'only-men'));
}

module.exports = { migrateLocal };
