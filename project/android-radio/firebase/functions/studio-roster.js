'use strict';
const { hash, text } = require('./studio-contract');
async function eligibleNicks({ db, auth, permissions }) {
  const result = []; let after;
  for (;;) {
    let query = db.collection('djKnuddelsLinks').orderBy('__name__', 'asc').limit(100);
    if (after) query = query.startAfter(after);
    const page = await query.get();
    for (const doc of page.docs) {
      const link = doc.data();
      if (!text(link.nick, 50) || !(await permissions.get(doc.id)).djBroadcast) continue;
      try { if ((await auth.getUser(doc.id)).disabled) continue; } catch { continue; }
      const normalized = link.nick.trim().normalize('NFC').toLowerCase();
      const index = (await db.doc('djKnuddelsNickIndex/' + hash(normalized)).get()).data();
      if (index?.uid === doc.id && index.revision === link.revision) result.push(link.nick);
    }
    if (page.docs.length < 100) break;
    after = page.docs.at(-1);
  }
  return result.sort((a, b) => a.localeCompare(b, 'de'));
}
module.exports = { eligibleNicks };
