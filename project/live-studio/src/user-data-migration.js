"use strict";
const fs = require("node:fs");

// Übernimmt beim ersten Start den bisherigen Profilordner an den neuen Ort.
// Der Ordner wird in einem Schritt umbenannt; es entsteht kein halb kopierter
// Stand, und der alte Ort verschwindet erst mit der erfolgreichen Übernahme.
// Ist der neue Ort bereits belegt, bleibt der alte Ordner unberührt. Scheitert
// das Umbenennen (etwa weil eine ältere Programmversion noch Dateien geöffnet
// hat), arbeitet dieser Start am bisherigen Ort weiter; der nächste Start
// versucht die Übernahme erneut.
function migrateUserData({ legacyPath, targetPath, fileSystem = fs }) {
  const exists = (candidate) => fileSystem.existsSync(candidate);
  if (!exists(legacyPath)) return { path: targetPath, migrated: false };
  if (exists(targetPath)) {
    if (fileSystem.readdirSync(targetPath).length > 0)
      return { path: targetPath, migrated: false, legacyKept: true };
    try {
      fileSystem.rmdirSync(targetPath);
    } catch (error) {
      return { path: legacyPath, migrated: false, error };
    }
  }
  try {
    fileSystem.renameSync(legacyPath, targetPath);
    return { path: targetPath, migrated: true };
  } catch (error) {
    // Hat eine gleichzeitig startende Instanz den Ordner schon übernommen,
    // gilt der neue Ort.
    return exists(legacyPath)
      ? { path: legacyPath, migrated: false, error }
      : { path: targetPath, migrated: false };
  }
}

module.exports = { migrateUserData };
