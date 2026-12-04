const { Timestamp, FieldValue } = require("firebase-admin/firestore");
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

// Genau eine begrenzte Query je erfolgreichem POST, auch bei Transaktions-Neuversuchen.
// Ausschließlich noch nicht quittierte Aufträge existieren in dieser privaten Collection.
async function pendingWishes(db, { includeOrigin = false } = {}) {
  const candidates = await db.collection("pendingWishes").orderBy("createdAt", "asc").limit(10).get();
  if (candidates.empty) return [];
  return db.runTransaction(async (transaction) => {
    const snapshots = await Promise.all(candidates.docs.map((item) => transaction.get(item.ref)));
    const now = Timestamp.now();
    return snapshots.flatMap((snapshot) => {
      if (!snapshot.exists) return [];
      const data = snapshot.data();
      const deadline = data.deliveryDeadlineAt?.toMillis?.() || 0;
      if (data.state !== "pending") {
        transaction.delete(snapshot.ref);
        return [];
      }
      if (deadline <= now.toMillis()) {
        const expiresAt = Timestamp.fromMillis(now.toMillis() + RETENTION_MS);
        transaction.set(db.doc(`users/${data.uid}/wishStatuses/${snapshot.id}`), {
          state: "discarded", position: null, failureReason: "delivery_timeout", updatedAt: now, expiresAt,
        }, { merge: true });
        transaction.set(db.doc(`wishOwners/${snapshot.id}`), { state: "discarded", wishText: null,
          wishDisplayName: FieldValue.delete(), failureReason: "delivery_timeout", expiresAt }, { merge: true });
        transaction.create(db.doc(`liveStudioWishOutbox/timeout-${snapshot.id}`), {
          schemaVersion: 1, sourceUpdatedAt: now.toMillis(), state: 'pending', createdAt: now, expiresAt,
          wishUpdates: [{ submissionId: snapshot.id, state: 'discarded', position: null }],
        });
        transaction.delete(snapshot.ref);
        return [];
      }
      return [{ submissionId: snapshot.id, text: data.text, displayName: data.displayName ?? null,
        ...(includeOrigin && ['web', 'android'].includes(data.origin) ? { origin: data.origin } : {}) }];
    });
  });
}

// Der Knuddels-Adapter schützt sowohl UTF-16-Länge als auch tatsächliche UTF-8-Bytes.
// Nicht ausgegebene Wünsche bleiben in pendingWishes und werden später erneut angeboten.
function fitKnuddelsReply(reply) {
  const bounded = { ...reply, wishes: [...reply.wishes] };
  const fits = () => { const json = JSON.stringify(bounded); return json.length <= 32768 && Buffer.byteLength(json, 'utf8') <= 32768; };
  while (!fits() && bounded.wishes.length) bounded.wishes.pop();
  return fits() ? bounded : null;
}

module.exports = { pendingWishes, fitKnuddelsReply };
