'use strict';
const fs = require('node:fs'), path = require('node:path');
const admin = require('node:module').createRequire(path.resolve(__dirname, '../firebase/functions-publish/package.json'));
const { initializeApp, deleteApp } = admin('firebase-admin/app');
const { getFirestore, Timestamp } = admin('firebase-admin/firestore');
const { localOnly } = require('./studio-v2-emulator-harness.cjs');
const { createQueue } = require('../firebase/functions/studio-queue');
const { createMigration } = require('../firebase/functions/studio-migration');
const C = require('../firebase/functions/studio-contract');
async function main() {
  localOnly();
  if (!process.argv.includes('--apply-local')) throw Error('Explizites --apply-local erforderlich; produktive Ziele werden nicht unterstützt.');
  const [operation, migrationId, argument] = process.argv.slice(2).filter(x => x !== '--apply-local');
  if (!C.text(migrationId, 128) || migrationId.includes('/')) throw Error('Gültige Migrationskennung erforderlich');
  const app = initializeApp({ projectId: process.env.GCLOUD_PROJECT }, 'studio-v2-migration-tool'), db = getFirestore(app);
  try {
    const queue = createQueue({ db, Timestamp }), migration = createMigration({ db, Timestamp, queue });
    let result;
    if (operation === 'prepare') {
      if (!C.text(argument, 128)) throw Error('Stabiler Quellnamensraum erforderlich');
      const ref = db.doc('studioMigrationBridge/current');
      await db.runTransaction(async tx => {
        const existing = (await tx.get(ref)).data();
        if (existing && existing.migrationId !== migrationId) C.fail(409, 'request_conflict');
        tx.set(ref, { migrationId, sourceNamespace: argument, phase: 'importing' });
      });
      result = { migrationId, prepared: true, sourceNamespace: argument };
    } else if (operation === 'reviewTargets') {
      result = await migration.reviewTargets(migrationId, JSON.parse(fs.readFileSync(path.resolve(argument), 'utf8')));
    } else if (operation === 'legacyReceipt') {
      const fixture = JSON.parse(fs.readFileSync(path.resolve(argument), 'utf8'));
      result = await require('./studio-v2-legacy-receipt.cjs').installLegacyReceiptFixture(db, Timestamp, queue, fixture);
    } else if (operation === 'import') {
      const chunk = JSON.parse(fs.readFileSync(path.resolve(argument), 'utf8'));
      if (chunk.migrationId !== migrationId) throw Error('Abweichende Migrationskennung');
      result = await migration.importChunk(chunk);
    } else if (['freeze', 'stagePending', 'install', 'verify', 'activate'].includes(operation)) {
      result = await migration[operation](migrationId);
      if (operation === 'freeze') await db.doc('studioMigrationBridge/current').set({ migrationId, phase: 'frozen' }, { merge: true });
      if (operation === 'activate') await db.doc('studioMigrationBridge/current').set({ migrationId, phase: 'active' }, { merge: true });
    } else throw Error('Operation prepare/import/freeze/install/verify/activate erforderlich');
    process.stdout.write(JSON.stringify(result) + '\n');
  } finally { await db.terminate(); await deleteApp(app); }
}
if (require.main === module) main().catch(e => { process.stderr.write((e.code ?? e.message) + '\n'); process.exitCode = 1; });
