// Eigener Status plus inhaltsfreies öffentliches Queuesignal; keine fremde Wunschliste.
export async function observeOwnWishStatus(client, uid, submissionId, receive, failure) {
  const { doc, onSnapshot } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js');
  let stopped = false, running = false, again = false, raw = null;
  async function refresh() {
    if (stopped || !raw || client.auth.currentUser?.uid !== uid) return;
    if (raw.wishRevision === undefined) { receive(raw); return; }
    if (running) { again = true; return; }
    running = true;
    try {
      do {
        again = false;
        const result = await client.callable('getWishStatus')({ submissionId });
        if (!stopped && client.auth.currentUser?.uid === uid && !again) receive({ ...raw, ...result.data });
      } while (again && !stopped);
    } catch (error) { if (!stopped) failure(error); }
    finally { running = false; }
  }
  const stopWish = onSnapshot(doc(client.db, 'users', uid, 'wishStatuses', submissionId), snapshot => {
    raw = snapshot.exists() ? snapshot.data() : null;
    if (!raw) receive(null); else void refresh();
  }, failure);
  let revision;
  const stopQueue = onSnapshot(doc(client.db, 'station', 'current'), snapshot => {
    const value = snapshot.data()?.queueRevision;
    if (value !== revision) { revision = value; void refresh(); }
  }, failure);
  return () => { stopped = true; stopWish(); stopQueue(); };
}
