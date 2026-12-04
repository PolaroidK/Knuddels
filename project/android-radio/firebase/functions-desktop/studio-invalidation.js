'use strict';
async function readStudioBinding(db, transaction) {
  return (await transaction.get(db.doc('studioBroadcast/current'))).data();
}
function invalidateStudioBinding(db, transaction, Timestamp, uid, state) {
  if (!state) return;
  if (state.ownerUid === uid) {
    transaction.set(db.doc('studioBroadcast/current'), { state: 'expired', validUntil: 0, wishboxOpen: false,
      revision: (state.revision ?? 0) + 1 }, { merge: true });
    transaction.set(db.doc('station/current'), { onAir: false, wishboxOpen: false, moderatorNick: null, topic: null,
      broadcastState: 'unknown', validUntil: 0, updatedAt: Timestamp.fromMillis(0), revision: (state.revision ?? 0) + 1 }, { merge: true });
  } else if (state.handover?.toUid === uid && state.handover.target) {
    const { target, ...handover } = state.handover;
    transaction.set(db.doc('studioBroadcast/current'), { handover: { ...handover, phase: 'cancelled' },
      revision: (state.revision ?? 0) + 1 }, { merge: true });
  }
}
module.exports = { readStudioBinding, invalidateStudioBinding };
