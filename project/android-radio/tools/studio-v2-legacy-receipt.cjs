'use strict';
const C = require('../firebase/functions/studio-contract');
const { updateNodes, wishRef } = require('../firebase/functions/studio-queue');
async function installLegacyReceiptFixture(db, Timestamp, queue, fixture) {
  const input = fixture.pending.input;
  if (fixture.commandId !== C.hash(fixture.uid + ':' + input.requestId) || input.requestId !== fixture.requestId) throw Error('Ungültige synthetische Belegzuordnung');
  return db.runTransaction(async tx => {
    const commandRef = db.doc('liveStudioWishCommands/' + fixture.commandId);
    if ((await tx.get(commandRef)).exists) return { installed: true, requestId: fixture.requestId };
    const meta = (await tx.get(db.doc(C.QUEUE))).data() ?? { nextSequence: 0, revision: 0 };
    if ((await tx.get(wishRef(db, fixture.submissionId))).exists) C.fail(409, 'request_conflict');
    const sequence = meta.nextSequence + 1, updates = await queue.nodes(tx, updateNodes(sequence));
    const legacyDigest = C.hash(JSON.stringify([input.requestId, input.submissionId, input.action, input.expectedState,
      input.expectedPosition, input.expectedSourceUpdatedAt, input.issuedAt]));
    tx.create(commandRef, { ...fixture.command, digest: legacyDigest, createdAt: Timestamp.now() });
    tx.create(wishRef(db, fixture.submissionId), { ...fixture.wish, active: true, provisional: false, contractVersion: 2,
      arrivalSequence: sequence, migrationDigest: C.digest(fixture), updatedAt: Timestamp.now() });
    updates.forEach(x => tx.set(x.ref, { count: x.count + 1 }));
    tx.set(db.doc(C.QUEUE), { nextSequence: sequence }, { merge: true }); queue.signal(tx, meta.revision + 1);
    return { installed: true, requestId: fixture.requestId, submissionId: fixture.submissionId };
  });
}
module.exports = { installLegacyReceiptFixture };
