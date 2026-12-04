'use strict';

// Erzeugt das Dateiinventar für die Freigabe von MyChannel Deploy.
// Dieses Modul verändert weder den Uploadordner noch eine Freigabedatei.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function inventory(root) {
  const base = path.resolve(root);
  for (let current = base; ; current = path.dirname(current)) {
    if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Verknüpfte Uploadpfade sind nicht erlaubt.');
    if (current === path.dirname(current)) break;
  }
  if (!fs.statSync(base).isDirectory()) throw new Error('Der Uploadstand ist kein Verzeichnis.');
  const files = [];
  const names = new Set();
  function visit(directory, relativeParts) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.name.trim() || entry.name === '.' || entry.name === '..' || /[\\/:]/.test(entry.name) || /[. ]$/.test(entry.name)) {
        throw new Error('Der Uploadstand enthält einen ungültigen Dateinamen.');
      }
      const parts = [...relativeParts, entry.name];
      const relative = parts.join('/');
      const absolute = path.join(directory, entry.name);
      const state = fs.lstatSync(absolute);
      if (state.isSymbolicLink()) throw new Error('Der Uploadstand enthält eine Verknüpfung.');
      if (state.isDirectory()) { visit(absolute, parts); continue; }
      if (!state.isFile()) throw new Error('Der Uploadstand enthält einen unzulässigen Eintrag.');
      const folded = relative.toLowerCase();
      if (names.has(folded)) throw new Error('Der Uploadstand enthält doppelte Dateinamen.');
      names.add(folded);
      const bytes = fs.readFileSync(absolute);
      const after = fs.lstatSync(absolute);
      if (!after.isFile() || after.isSymbolicLink() || after.size !== state.size || after.mtimeMs !== state.mtimeMs || bytes.length !== state.size) {
        throw new Error('Der Uploadstand wurde während der Inventarisierung verändert.');
      }
      files.push({ path: relative, size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
    }
  }
  visit(base, []);
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  if (!files.length) throw new Error('Ein leerer Uploadstand kann nicht freigegeben werden.');
  return files;
}

function createManifest(root, { appName, appVersion, buildNumber, releaseId = crypto.randomUUID() }) {
  if (!['Hall of Games', 'Michasecke', 'OnlyMen', 'MischWerk'].includes(appName) ||
      typeof appVersion !== 'string' || !/^[0-9]+\.[0-9]+(?:\.[0-9]+)?$/.test(appVersion) || /\s/.test(appVersion) ||
      !Number.isSafeInteger(buildNumber) || buildNumber < 1 ||
      typeof releaseId !== 'string' || !releaseId.trim()) {
    throw new Error('Ungültige Angaben für die UserApp-Freigabe.');
  }
  return { schemaVersion: 1, appName, appVersion, buildNumber, releaseId, files: inventory(root) };
}

module.exports = { inventory, createManifest };
