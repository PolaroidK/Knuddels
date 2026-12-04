'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Verlegt nur frühere lokale Entwicklerbestände; die Anwendung liest sie nicht als Profile.
function migrateLocal(areaRoot, repositoryRoot) {
  const root = path.resolve(repositoryRoot);
  const area = path.resolve(areaRoot);
  if (area !== path.join(root, 'project', 'live-studio')) throw new Error('Ungültiger Live-Studio-Arbeitsbereich.');
  if (fs.existsSync(area) && fs.lstatSync(area).isSymbolicLink()) throw new Error('Der Live-Studio-Arbeitsbereich ist eine Verknüpfung.');
  const localRoot = path.join(root, '.local');
  if (fs.existsSync(localRoot) && fs.lstatSync(localRoot).isSymbolicLink()) throw new Error('Der lokale Zielbereich ist eine Verknüpfung.');
  const destination = path.join(localRoot, 'live-studio');
  const names = ['.build', 'build-local'];
  for (const name of names) {
    const source = path.join(area, name);
    const target = path.join(destination, name);
    if (!fs.existsSync(source)) continue;
    const sourceInfo = fs.lstatSync(source);
    if (sourceInfo.isSymbolicLink() || !sourceInfo.isDirectory()) throw new Error('Ein verknüpfter oder ungültiger Live-Studio-Altbestand wird nicht verschoben.');
    if (fs.existsSync(target)) throw new Error('Lokale Live-Studio-Daten liegen an beiden Orten; vorhandene Daten bleiben erhalten.');
    if (fs.existsSync(destination) && fs.lstatSync(destination).isSymbolicLink()) throw new Error('Der lokale Live-Studio-Zielordner ist eine Verknüpfung.');
    fs.mkdirSync(destination, { recursive: true });
    if (fs.lstatSync(destination).isSymbolicLink()) throw new Error('Der lokale Live-Studio-Zielordner ist eine Verknüpfung.');
    fs.renameSync(source, target);
  }
}
if (require.main === module) {
  const area = path.resolve(__dirname, '..');
  migrateLocal(area, path.resolve(area, '..', '..'));
}
module.exports = { migrateLocal };
