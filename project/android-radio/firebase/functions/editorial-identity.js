"use strict";
const { createHash } = require('node:crypto');

// Eine Namensangabe im öffentlichen Inhalt ist nie selbst eine Kontozuordnung.
function createEditorialIdentity({ db, permissions, HttpsError }) {
  async function read(uid, tx, capability) {
    const get = ref => tx ? tx.get(ref) : ref.get();
    const rights = await permissions.get(uid, tx);
    if (!rights[capability]) throw new HttpsError('permission-denied', 'Diese Aufgabe ist nicht freigegeben.');
    const binding = (await get(db.doc('editorialBindings/' + uid))).data();
    if (!binding || !/^[a-zA-Z0-9_-]{1,80}$/.test(binding.profileId || '') || !Number.isSafeInteger(binding.revision))
      throw new HttpsError('failed-precondition', 'Deinem Konto ist noch kein Teamprofil zugeordnet.');
    const [profileOwner, link] = await Promise.all([
      get(db.doc('editorialProfileOwners/' + binding.profileId)), get(db.doc('djKnuddelsLinks/' + uid)),
    ]);
    const current = link.data();
    const normalized = typeof current?.nick === 'string' ? current.nick.trim().normalize('NFC').toLowerCase() : '';
    if (!normalized || current.normalizedNick !== normalized || current.revision !== binding.nickRevision || current.nick !== binding.nick ||
        profileOwner.data()?.uid !== uid || profileOwner.data()?.revision !== binding.revision)
      throw new HttpsError('failed-precondition', 'Deine Profil- oder Nickzuordnung muss überprüft werden.');
    const index = (await get(db.doc('djKnuddelsNickIndex/' + createHash('sha256').update(normalized).digest('hex')))).data();
    if (index?.uid !== uid || index.revision !== current.revision)
      throw new HttpsError('failed-precondition', 'Deine Nickzuordnung muss überprüft werden.');
    return { uid, profileId: binding.profileId, nick: current.nick, normalizedNick: normalized, bindingRevision: binding.revision };
  }
  return { read };
}
module.exports = { createEditorialIdentity };
