'use strict';

// Stellt einen vollständig vorbereiteten UserApp-Stand samt externer Freigabe bereit.
// Das Ziel wird vom aufrufenden Auslieferungsweg vorgegeben; dieses Modul lädt nichts hoch.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createManifest, inventory } = require('./userapp-inventory.cjs');

function noLinks(target) {
  for (let current = path.resolve(target); ; current = path.dirname(current)) {
    try {
      if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Verknüpfte Auslieferungsziele sind nicht erlaubt.');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (current === path.dirname(current)) break;
  }
}

// Löscht ausschließlich den eigenen Arbeitsordner .userapp-* direkt im Auslieferungsordner.
function removeWork(work, root) {
  const resolved = path.resolve(work);
  if (path.dirname(resolved) !== root || !path.basename(resolved).startsWith('.userapp-')) {
    throw new Error('Löschziel liegt außerhalb des eigenen Arbeitsordners.');
  }
  if (!fs.existsSync(resolved)) return;
  noLinks(resolved);
  fs.rmSync(resolved, { recursive: true, force: true });
}

function publish(source, outputRoot, metadata) {
  const root = path.resolve(outputRoot);
  const candidate = path.resolve(source);
  const initial = createManifest(candidate, metadata);
  const app = initial.appName;
  noLinks(candidate); noLinks(root);
  if (candidate === root || candidate.startsWith(root + path.sep) || root.startsWith(candidate + path.sep)) {
    throw new Error('Buildquelle und Auslieferungsordner müssen getrennt sein.');
  }
  fs.mkdirSync(root, { recursive: true });
  const approvals = path.join(root, '.freigaben');
  noLinks(approvals); fs.mkdirSync(approvals, { recursive: true });
  const target = path.join(root, app), approval = path.join(approvals, app + '.json');
  noLinks(target); noLinks(approval);
  const work = fs.mkdtempSync(path.join(root, '.userapp-' + crypto.randomUUID() + '-'));
  const stage = path.join(work, 'candidate'), previous = path.join(work, 'previous');
  const oldApproval = path.join(work, 'previous-approval.json');
  const newApproval = path.join(work, 'approval.json');
  const lock = path.join(approvals, '.' + app + '.lock');
  let fd, savedApproval = false, savedTarget = false, installed = false, approved = false, previousManifest = null, previousBytes = null;
  try {
    fd = fs.openSync(lock, 'wx');
    if (fs.existsSync(target) !== fs.existsSync(approval)) throw new Error('Vorhandener Uploadstand oder Freigabe ist unvollständig; beide bleiben erhalten.');
    if (fs.existsSync(target)) {
      previousBytes = fs.readFileSync(approval);
      const old = JSON.parse(previousBytes.toString('utf8').replace(/^\uFEFF/, ''));
      if (old.schemaVersion !== 1 || old.appName !== app || !Array.isArray(old.files)) throw new Error('Vorhandene Freigabe hat eine unbekannte Identität.');
      const expected = old.files.map(file => ({ path: file.path, size: file.size, sha256: String(file.sha256).toLowerCase() }))
        .sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
      if (JSON.stringify(expected) !== JSON.stringify(inventory(target))) throw new Error('Vorhandener Stand entspricht nicht seiner Freigabe und bleibt erhalten.');
      previousManifest = expected;
    }
    fs.cpSync(candidate, stage, { recursive: true, errorOnExist: true, force: false });
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (!same(initial.files, inventory(stage)) || !same(initial.files, inventory(candidate))) throw new Error('Der vorbereitete Stand wurde verändert.');
    fs.writeFileSync(newApproval, JSON.stringify(initial, null, 2) + '\n', { flag: 'wx' });
    if (previousManifest && (!fs.readFileSync(approval).equals(previousBytes) || !same(previousManifest, inventory(target)))) {
      throw new Error('Die bisherige Auslieferung wurde während der Vorbereitung verändert und bleibt erhalten.');
    }
    if (fs.existsSync(approval)) { fs.renameSync(approval, oldApproval); savedApproval = true; }
    if (fs.existsSync(target)) { fs.renameSync(target, previous); savedTarget = true; }
    fs.renameSync(stage, target); installed = true;
    if (!same(initial.files, inventory(target))) throw new Error('Der bereitgestellte Stand stimmt nicht mit der Freigabe überein.');
    fs.renameSync(newApproval, approval); approved = true;
    return { target, approval, fileCount: initial.files.length, releaseId: initial.releaseId };
  } catch (error) {
    if (installed && !approved && fs.existsSync(target)) fs.renameSync(target, stage);
    if (savedTarget && !fs.existsSync(target)) fs.renameSync(previous, target);
    if (savedApproval && !fs.existsSync(approval)) fs.renameSync(oldApproval, approval);
    throw error;
  } finally {
    if (fd !== undefined) { fs.closeSync(fd); fs.unlinkSync(lock); }
    // Bei einem fehlgeschlagenen Rollback bleiben Sicherungen zur Wiederherstellung erhalten.
    if (!fs.existsSync(previous) && !fs.existsSync(oldApproval)) removeWork(work, root);
    else if (approved) removeWork(work, root);
  }
}

module.exports = { publish };
