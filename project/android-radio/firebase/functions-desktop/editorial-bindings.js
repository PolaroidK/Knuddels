"use strict";
const { createHash } = require("node:crypto");

// Private, inhabergepflegte Zuordnung. Ein angezeigter Name begründet kein Recht.
function createEditorialBindings({ db, auth, Timestamp, isManager }) {
  const fail = (code, message) => { throw Object.assign(new Error(message), { status: code === "permission_denied" ? 403 : 409, code }); };
  const validUid = value => typeof value === "string" && value.length > 0 && value.length <= 128 && !/[\u0000-\u001f\u007f/]/u.test(value);
  const validProfile = value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
  const hash = value => createHash("sha256").update(value).digest("hex");
  // Teamprofile stehen ausschließlich in editorialTeam/current.profiles.
  const profilesFor = value => Array.isArray(value?.profiles) ? value.profiles : [];
  async function get(caller, uid) {
    if (!caller?.uid || caller.email_verified !== true || !validUid(uid) || !await isManager(caller.uid))
      fail("permission_denied", "Nur die Kontoinhaberin oder der Kontoinhaber darf Zuordnungen einsehen.");
    const [binding, team, link] = await Promise.all([
      db.doc(`editorialBindings/${uid}`).get(), db.doc('editorialTeam/current').get(), db.doc(`djKnuddelsLinks/${uid}`).get(),
    ]);
    const value = binding.data(), profiles = profilesFor(team.data());
    return { profileId: value?.profileId || null, revision: value?.revision || 0,
      nick: typeof link.data()?.nick === 'string' ? link.data().nick : '',
      profiles: profiles.filter(profile => validProfile(profile?.id) && typeof profile.nick === 'string')
        .map(profile => ({ id: profile.id, nick: profile.nick })) };
  }
  async function set(caller, input) {
    if (!caller?.uid || caller.email_verified !== true || !validUid(input?.uid) ||
        !(input.profileId === null || validProfile(input.profileId)) || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 ||
        Object.keys(input).sort().join(",") !== "expectedRevision,profileId,uid")
      fail("invalid_request", "Bitte prüfe die Kontozuordnung.");
    if (!await isManager(caller.uid)) fail("permission_denied", "Nur die Kontoinhaberin oder der Kontoinhaber darf Zuordnungen verwalten.");
    let account;
    try { account = await auth.getUser(input.uid); } catch { fail("account_unavailable", "Das Konto ist nicht mehr verfügbar."); }
    if (!account.email || account.disabled) fail("account_unavailable", "Das Konto ist gesperrt oder nicht verfügbar.");
    return db.runTransaction(async tx => {
      if (!await isManager(caller.uid, tx)) fail("permission_denied", "Die Verwaltungsfreigabe wurde entzogen.");
      const ref = db.doc(`editorialBindings/${input.uid}`);
      const [currentSnapshot, teamSnapshot, linkSnapshot] = await Promise.all([
        tx.get(ref), tx.get(db.doc("editorialTeam/current")), tx.get(db.doc(`djKnuddelsLinks/${input.uid}`)),
      ]);
      const current = currentSnapshot.data();
      if ((current?.revision || 0) !== input.expectedRevision) fail("binding_changed", "Die Zuordnung wurde inzwischen geändert.");
      const oldId = current?.profileId || null;
      const oldIndexRef = oldId ? db.doc(`editorialProfileOwners/${oldId}`) : null;
      const newIndexRef = input.profileId ? db.doc(`editorialProfileOwners/${input.profileId}`) : null;
      const link = linkSnapshot.data();
      const normalized = typeof link?.nick === "string" ? link.nick.trim().normalize("NFC").toLowerCase() : "";
      const nickIndexRef = normalized ? db.doc(`djKnuddelsNickIndex/${hash(normalized)}`) : null;
      const [oldIndex, newIndex, nickIndex] = await Promise.all([
        oldIndexRef ? tx.get(oldIndexRef) : null,
        newIndexRef && input.profileId !== oldId ? tx.get(newIndexRef) : null,
        nickIndexRef ? tx.get(nickIndexRef) : null,
      ]);
      if (oldIndexRef && oldIndex?.data()?.uid !== input.uid) fail("binding_changed", "Die gespeicherte Zuordnung ist unvollständig.");
      if (input.profileId) {
        const profiles = profilesFor(teamSnapshot.data());
        if (!profiles.some(profile => profile.id === input.profileId)) fail("profile_unavailable", "Das ausgewählte Teamprofil ist nicht verfügbar.");
        if (newIndex?.exists && newIndex.data()?.uid !== input.uid) fail("profile_assigned", "Dieses Teamprofil ist bereits einem anderen Konto zugeordnet.");
        if (!normalized || link.normalizedNick !== normalized || typeof link.revision !== "string" ||
            nickIndex?.data()?.uid !== input.uid || nickIndex.data()?.revision !== link.revision)
          fail("nick_required", "Bitte ordne dem Konto zuerst einen bestätigten Moderationsnick zu.");
      }
      const revision = input.expectedRevision + 1;
      if (!Number.isSafeInteger(revision)) fail("binding_changed", "Die Zuordnung kann nicht aktualisiert werden.");
      const updatedAt = Timestamp.now();
      if (oldIndexRef && oldId !== input.profileId) tx.delete(oldIndexRef);
      if (newIndexRef) tx.set(newIndexRef, { uid: input.uid, revision });
      tx.set(ref, { profileId: input.profileId, nick: input.profileId ? link.nick : "", nickRevision: input.profileId ? link.revision : "", revision, updatedAt, updatedBy: caller.uid });
      return { saved: true, revision };
    });
  }
  return { get, set };
}
module.exports = { createEditorialBindings };
