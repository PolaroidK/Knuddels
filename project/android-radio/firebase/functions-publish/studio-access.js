'use strict';
const { fail, hash, targetVersion, targetHash, text } = require('./studio-contract');
// Auth ist eine eigene Vertrauensgrenze; Firestore-Revisionen werden im Fachcommit erneut gelesen.
function createStudioAccess({ db, auth, permissions }) {
  async function account(uid) {
    let user;
    try { user = await auth.getUser(uid); } catch { fail(403, 'permission_denied'); }
    if (user.disabled) fail(403, 'permission_denied');
  }
  async function read(uid, tx) {
    const read = ref => tx ? tx.get(ref) : ref.get();
    const rights = await permissions.get(uid, tx);
    if (!rights.djBroadcast) fail(403, 'permission_denied');
    const link = (await read(db.doc('djKnuddelsLinks/' + uid))).data();
    if (!text(link?.nick, 50) || typeof link.revision !== 'string') fail(403, 'nick_required');
    const normalized = link.nick.trim().normalize('NFC').toLowerCase();
    const index = (await read(db.doc('djKnuddelsNickIndex/' + hash(normalized)))).data();
    if (index?.uid !== uid || index.revision !== link.revision || link.normalizedNick !== normalized) fail(403, 'nick_required');
    const target = await read(db.doc(`users/${uid}/profiles/account/djAccess/server`));
    const protocol = (await read(db.doc('studioProtocol/current'))).data();
    if (!target.exists || !targetVersion(target) || protocol?.targetReviewComplete !== true) fail(403, 'target_not_approved');
    targetHash(target.data()); // Aktuelle Felder sind nach Einführung ausschließlich inhabergepflegt.
    return { uid, nick: link.nick, linkRevision: link.revision, permissionRevision: rights.revision,
      targetBindingRevision: targetVersion(target) };
  }
  return { account, read };
}
module.exports = { createStudioAccess };
