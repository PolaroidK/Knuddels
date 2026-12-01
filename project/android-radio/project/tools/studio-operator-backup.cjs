'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const C = require('../firebase/functions/studio-contract');
const { validatePrivatePath, openPrivateFile, assertPrivateFile } = require('./studio-operator-private.cjs');
const ROOT = path.resolve(__dirname, '../../../../build/android-radio/studio-operator-private');
const fail = code => { throw Object.assign(new Error(code), { code }); };
function validateDestination(file) {
  validatePrivatePath(file);
  if (!file || !path.isAbsolute(file)) fail('private_backup_destination_required');
  const relative = path.relative(ROOT, path.resolve(file));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || path.extname(file) !== '.jsonl') fail('private_backup_destination_required');
}
function encode(value) {
  if (typeof value === 'number' && !Number.isFinite(value)) return { __firestoreType: 'number', value: String(value) };
  if (value?.toMillis && Number.isInteger(value.seconds)) return { __firestoreType: 'timestamp', seconds: value.seconds, nanoseconds: value.nanoseconds };
  if (Buffer.isBuffer(value)) return { __firestoreType: 'bytes', base64: value.toString('base64') };
  if (value instanceof Date) return { __firestoreType: 'date', iso: value.toISOString() };
  if (value?.firestore && typeof value.path === 'string') return { __firestoreType: 'reference', path: value.path };
  if (typeof value?.latitude === 'number' && typeof value?.longitude === 'number') return { __firestoreType: 'geopoint', latitude: value.latitude, longitude: value.longitude };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
  return value;
}
async function fileProof(file) {
  validateDestination(file);
  assertPrivateFile(file);
  const hash = require('node:crypto').createHash('sha256'); let bytes = 0;
  for await (const data of fs.createReadStream(file)) { hash.update(data); bytes += data.length; }
  return { artifactHash: hash.digest('hex'), bytes };
}
async function backupOriginals(db, file, header) {
  validateDestination(file);
  const handle = await openPrivateFile(file);
  const output = handle.createWriteStream({ autoClose: false });
  let count = 0; const ids = new Set();
  const line = async value => { if (!output.write(JSON.stringify(value) + '\n')) await once(output, 'drain'); };
  const record = async doc => { if (doc.exists) { await line({ path: doc.ref.path, version: C.targetVersion(doc), data: encode(doc.data()) }); count++; } };
  try {
    await line({ ...header, format: 'studio-original-backup-v1' });
    for (const name of ['pendingWishes', 'liveStudioWishes']) {
      let after;
      for (;;) {
        let query = db.collection(name).orderBy('__name__').limit(100); if (after) query = query.startAfter(after);
        const page = await query.get();
        for (const doc of page.docs) {
          const id = name === 'pendingWishes' ? doc.id : doc.data().submissionId;
          if (C.WISH.test(id)) ids.add(id);
          await record(doc);
        }
        if (page.size < 100) break; after = page.docs.at(-1);
      }
    }
    for (const id of ids) {
      const owner = await db.doc('wishOwners/' + id).get(); await record(owner);
      if (owner.data()?.uid) await record(await db.doc(`users/${owner.data().uid}/wishStatuses/${id}`).get());
    }
    output.end(); await once(output, 'finish'); await handle.sync();
  } finally { output.destroy(); await handle.close(); }
  return { ...await fileProof(file), documents: count };
}
module.exports = { backupOriginals, fileProof, validateDestination };
