"use strict";
const { createHash, randomUUID } = require("node:crypto");
const { createPermissions } = require("./permissions.generated");
const { readStudioBinding, invalidateStudioBinding } = require('./studio-invalidation');
const LINKS = "djKnuddelsLinks/";
const INDEX = "djKnuddelsNickIndex/";
const failure = (status, code) => Object.assign(new Error(code), { status, code });
const validUid = uid => typeof uid === "string" && uid.length > 0 && uid.length <= 128 && !/[\u0000-\u001f\u007f/]/u.test(uid);
function normalizeNick(value) {
  if (typeof value !== "string") throw failure(400, "invalid_knuddels_nick");
  const nick = value.trim().normalize("NFC");
  if (!nick || nick.length > 50 || /[\u0000-\u001f\u007f-\u009f]/u.test(nick)) throw failure(400, "invalid_knuddels_nick");
  return { nick, normalizedNick: nick.toLowerCase() };
}
const nickKey = nick => createHash("sha256").update(nick).digest("hex");

function createDjKnuddelsLinks({ db, Timestamp, auth }) {
  const permissions = createPermissions({ db });
  async function save(input) {
    if (!input || input.operation !== "setDjKnuddelsLink" || Object.keys(input).sort().join(",") !== "knuddelsNick,operation,uid" || !validUid(input.uid)
        || typeof input.knuddelsNick !== "string") throw failure(400, "invalid_request");
    const next = input.knuddelsNick.trim() ? normalizeNick(input.knuddelsNick) : null;
    if (next) {
      let account;
      try { account = await auth.getUser(input.uid); } catch { throw failure(409, "dj_account_unavailable"); }
      if (account.disabled) throw failure(409, "dj_account_unavailable");
    }
    return db.runTransaction(async transaction => {
      const linkRef = db.doc(LINKS + input.uid);
      const old = (await transaction.get(linkRef)).data();
      const access = await transaction.get(db.doc(`users/${input.uid}/profiles/account/djAccess/server`));
      const targetPermissions = next ? await permissions.get(input.uid, transaction) : null;
      const oldIndexRef = old?.normalizedNick ? db.doc(INDEX + nickKey(old.normalizedNick)) : null;
      const nextIndexRef = next ? db.doc(INDEX + nickKey(next.normalizedNick)) : null;
      const oldIndex = oldIndexRef ? await transaction.get(oldIndexRef) : null;
      const nextIndex = nextIndexRef ? await transaction.get(nextIndexRef) : null;
      const studio = await readStudioBinding(db, transaction);
      if (next && !access.exists) throw failure(409, "dj_access_required");
      if (next && !targetPermissions.djBroadcast) throw failure(409, "dj_access_required");
      if (nextIndex?.exists && nextIndex.data().uid !== input.uid) throw failure(409, "nickname_already_linked");
      if (oldIndex?.exists && oldIndex.data().uid !== input.uid) throw failure(409, "link_conflict");
      if (next && nextIndex?.exists && typeof old?.revision === "string"
          && old.nick === next.nick && old.normalizedNick === next.normalizedNick
          && old.revision === nextIndex.data().revision && nextIndex.data().uid === input.uid)
        return { saved: true, knuddelsNick: old.nick };
      if (!next && !old) return { saved: true, knuddelsNick: "" };
      invalidateStudioBinding(db, transaction, Timestamp, input.uid, studio);
      if (oldIndexRef && oldIndex?.exists) transaction.delete(oldIndexRef);
      if (next) {
        const revision = randomUUID();
        transaction.set(linkRef, { ...next, revision, updatedAt: Timestamp.now() });
        transaction.set(nextIndexRef, { uid: input.uid, normalizedNick: next.normalizedNick, revision });
      } else transaction.delete(linkRef);
      return { saved: true, knuddelsNick: next?.nick || "" };
    });
  }
  return { save };
}
module.exports = { createDjKnuddelsLinks, normalizeNick, nickKey };
