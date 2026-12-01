const { createHash } = require('node:crypto');
const DAY = 86_400_000;
const hash = value => createHash('sha256').update(value).digest('hex');
const millis = value => typeof value?.toMillis === 'function' ? value.toMillis() : 0;

function unusedAnonymous(user, cutoff) {
  if (!user || user.email || user.phoneNumber || user.providerData?.length || user.tenantId ||
      user.multiFactor?.enrolledFactors?.length || Object.keys(user.customClaims || {}).length || user.disabled) return false;
  const times = [user.metadata?.creationTime, user.metadata?.lastSignInTime, user.metadata?.lastRefreshTime]
    .filter(Boolean).map(value => Date.parse(value));
  return times.length >= 2 && times.every(time => Number.isFinite(time) && time < cutoff);
}

// Die Speicherprüfung kennt ausschließlich Hörerbelege. Unbekannte Unterordner schützen ein Konto.
function listenerCleanupStore(db, Timestamp) {
  async function protectedUser(uid) {
    const refs = ['accountPermissions', 'djKnuddelsLinks'].map(name => db.doc(`${name}/${uid}`));
    if ((await db.getAll(...refs)).some(doc => doc.exists)) return true;
    const root = db.doc(`users/${uid}`);
    if ((await root.get()).exists || (await root.listCollections()).length) return true;
    for (const name of ['wishOwners', 'pendingWishes']) {
      if (!(await db.collection(name).where('uid', '==', uid).limit(1).get()).empty) return true;
    }
    // Stimmen enthalten absichtlich keine UID. Ihre privaten Quittungen schützen auch zurückgenommene Stimmen.
    for (const month of (await db.collection('listenerChartMonths').get()).docs) {
      if (!(await month.ref.collection('commands').where('owner', '==', hash(uid)).limit(1).get()).empty) return true;
    }
    return false;
  }
  async function pruneExpired(clock, apply) {
    let removed = 0;
    for (const user of await db.collection('users').listDocuments()) {
      if (removed >= 300) break;
      const expired = await user.collection('wishStatuses').where('expiresAt', '<=', Timestamp.fromMillis(clock)).limit(300 - removed).get();
      for (const doc of expired.docs) {
        const parts = doc.ref.path.split('/');
        if (parts.length !== 4 || parts[0] !== 'users' || parts[2] !== 'wishStatuses') continue;
        const [uid, id] = [parts[1], parts[3]];
        const ownerRef = db.doc(`wishOwners/${id}`), pendingRef = db.doc(`pendingWishes/${id}`);
        const didRemove = await db.runTransaction(async tx => {
          const [status, owner, pending] = await Promise.all([doc.ref, ownerRef, pendingRef].map(ref => tx.get(ref)));
          const data = status.data(), mapping = owner.data();
          if (!status.exists || !['done', 'discarded'].includes(data.state) || !millis(data.expiresAt) ||
              millis(data.expiresAt) > clock || pending.exists || (owner.exists &&
                (mapping.uid !== uid || !['done', 'discarded'].includes(mapping.state) || !millis(mapping.expiresAt) || millis(mapping.expiresAt) > clock))) return false;
          if (apply) { tx.delete(doc.ref); if (owner.exists) tx.delete(ownerRef); }
          return true;
        });
        if (didRemove) removed++;
      }
    }
    return removed;
  }
  async function removeOldLimits(uid, cutoff) {
    await db.runTransaction(async tx => {
      const wish = db.doc(`wishSubmitLimits/${uid}`), chart = db.doc(`listenerChartLimits/${hash(uid)}`);
      const docs = await Promise.all([wish, chart].map(ref => tx.get(ref)));
      if (docs[0].exists && millis(docs[0].data().lastAcceptedAt) < cutoff) tx.delete(wish);
      if (docs[1].exists && millis(docs[1].data().updatedAt) < cutoff) tx.delete(chart);
    });
  }
  return { protectedUser, pruneExpired, removeOldLimits };
}

function createListenerAccountCleanup({ auth, store, now = Date.now }) {
  return async ({ apply = false, minIdleDays = 30 } = {}) => {
    if (!Number.isFinite(minIdleDays) || minIdleDays < 1) throw new Error('Die Mindestfrist beträgt einen Tag.');
    const clock = now(), cutoff = clock - minIdleDays * DAY;
    const result = { scanned: 0, eligible: 0, deleted: 0, protected: 0, expiredWishes: await store.pruneExpired(clock, apply) };
    let pageToken;
    do {
      const page = await auth.listUsers(1000, pageToken);
      for (const user of page.users) {
        result.scanned++;
        if (!unusedAnonymous(user, cutoff)) continue;
        if (await store.protectedUser(user.uid)) { result.protected++; continue; }
        // Vor jedem Eingriff erneut lesen: eine Anmeldung oder Verknüpfung während des Laufs schützt das Konto.
        let fresh;
        try { fresh = await auth.getUser(user.uid); }
        catch (error) { if (error.code === 'auth/user-not-found') continue; throw error; }
        if (!unusedAnonymous(fresh, cutoff) || await store.protectedUser(user.uid)) { result.protected++; continue; }
        result.eligible++;
        if (apply) {
          await auth.deleteUser(user.uid);
          result.deleted++;
          await store.removeOldLimits(user.uid, cutoff);
        }
      }
      pageToken = page.pageToken;
    } while (pageToken);
    return result;
  };
}
module.exports = { unusedAnonymous, listenerCleanupStore, createListenerAccountCleanup };
