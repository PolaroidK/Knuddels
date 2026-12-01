'use strict';
const fs = require('node:fs'), path = require('node:path');
const C = require('../firebase/functions/studio-contract');
const { validatePrivatePath, openPrivateFile, assertPrivateFile } = require('./studio-operator-private.cjs');
async function writeTargetReview(db, actor, migrationId, file) {
  const root = path.resolve(__dirname, '../../../../build/android-radio/studio-operator-private');
  if (!C.text(migrationId, 128) || migrationId.includes('/') || !file || !path.isAbsolute(file)) throw Error('private_target_review_required');
  const relative = path.relative(root, file);
  if (relative.startsWith('..') || path.isAbsolute(relative) || path.extname(file) !== '.json') throw Error('private_target_review_required');
  validatePrivatePath(file);
  let ancestor = path.dirname(file); while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
  const normal = value => process.platform === 'win32' ? path.resolve(value).toLowerCase() : path.resolve(value);
  if (normal(ancestor) !== normal(fs.realpathSync(ancestor))) throw Error('private_target_review_required');
  const rows = await db.collectionGroup('djAccess').select('host', 'port', 'tls', 'mountpoint', 'moderatorId').get();
  const bindings = rows.docs.filter(x => /^users\/[^/]+\/profiles\/account\/djAccess\/server$/.test(x.ref.path)).map(x => ({
    uid: x.ref.path.split('/')[1], targetBindingRevision: C.targetVersion(x), targetHash: C.targetHash(x.data()),
    approved: false, target: x.data() }));
  const value = { schemaVersion: 1, environment: actor.environment, projectId: actor.projectId,
    projectNumber: actor.projectNumber, migrationId, bindings };
  const serialized = JSON.stringify(value, null, 2);
  const handle = await openPrivateFile(file);
  try { await handle.writeFile(serialized); await handle.sync(); } finally { await handle.close(); }
  assertPrivateFile(file);
  return { targets: bindings.length, approved: false, fileHash: C.hash(serialized) };
}
module.exports = { writeTargetReview };
