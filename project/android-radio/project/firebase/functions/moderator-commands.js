"use strict";

const { createHash } = require("node:crypto");
const { commandStatus, attemptStatus } = require("./command-status");

// Teamänderungen über submitModeratorChange: Profilpflege oder Moderatoren-Nickaufträge an Knuddels samt Statusabfrage.
const MAX_KNUDDELS_REVISION_AGE_MS = 120_000;
const MODERATOR_COMMAND_ID = /^[a-zA-Z0-9_-]{16,80}$/;

function currentKnuddelsRevision(snapshot) {
  if (!snapshot?.exists) return null;
  const data = snapshot.data();
  if (!Number.isInteger(data.revision) || data.revision < 0 || typeof data.observedAt?.toMillis !== "function") return null;
  const age = Date.now() - data.observedAt.toMillis();
  return age >= -30_000 && age <= MAX_KNUDDELS_REVISION_AGE_MS ? data.revision : null;
}

function cleanModeratorCommand(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      typeof data.commandId !== "string" || !MODERATOR_COMMAND_ID.test(data.commandId) ||
      !Number.isInteger(data.expectedRevision) || data.expectedRevision < 0 ||
      !["add", "remove"].includes(data.operation) || typeof data.nick !== "string") return null;
  const nick = data.nick.replace(/\s+/g, " ").trim();
  if (!nick || nick.length > 50 || /[\u0000-\u001f\u007f]/.test(nick)) return null;
  return { commandId: data.commandId, operation: data.operation,
    expectedRevision: data.expectedRevision, nick };
}

function createModeratorCommands({ db, Timestamp, HttpsError, permissions, identity, editorCapability, submitProfileChange, bumpTeam }) {
  async function submit(request) {
    if (["saveProfile", "removeProfile"].includes(request.data?.operation)) {
      const uid = request.auth?.uid;
      if (!uid || request.auth.token?.email_verified !== true) throw new HttpsError('unauthenticated', 'Bitte melde dich mit einem bestätigten Konto an.');
      const access = await permissions.get(uid);
      const actor = access.teamProfilesEdit ? await editorCapability(request, "teamProfilesEdit") :
        { ...(await identity.read(uid, null, 'teamOwnEdit')), ownOnly: true };
      return submitProfileChange(request.data, actor);
    }
    if ((await db.doc('studioProtocol/current').get()).data()?.authority === 'studio')
      throw new HttpsError('failed-precondition', 'Moderationsfreigaben werden über die zentrale Kontenverwaltung gepflegt.');
    const actor = await editorCapability(request, "owner");
    const command = cleanModeratorCommand(request.data);
    if (!command) throw new HttpsError("invalid-argument", "Bitte prüfe den Moderatoren-Nick.");
    const normalized = { ...command };
    delete normalized.commandId;
    const digest = createHash("sha256").update(JSON.stringify(normalized), "utf8").digest("hex");
    const ref = db.doc(`moderatorCommands/${command.commandId}`);
    const ownerRef = db.doc(`moderatorCommandOwners/${command.commandId}`);
    const teamRef = db.doc("editorialTeam/current");
    const knuddelsRevisionRef = db.doc("knuddelsRevisions/team");
    const changeRef = db.doc(`moderatorChanges/${command.commandId}`);
    return db.runTransaction(async (transaction) => {
      const [existing, ownerSnapshot, teamSnapshot, knuddelsRevisionSnapshot, contentSignal] = await Promise.all([
        transaction.get(ref), transaction.get(ownerRef), transaction.get(teamRef), transaction.get(knuddelsRevisionRef), transaction.get(db.doc('publicContent/revisions')),
      ]);
      if (existing.exists) {
        const saved = existing.data();
        if ((ownerSnapshot.exists ? ownerSnapshot.data().uid : saved.requestedBy) !== actor.uid || saved.digest !== digest) {
          throw new HttpsError("already-exists", "Diese Auftragskennung ist bereits vergeben.");
        }
        return { commandId: command.commandId, state: saved.state };
      }
      const knuddelsRevision = currentKnuddelsRevision(knuddelsRevisionSnapshot);
      if (knuddelsRevision === null) {
        throw new HttpsError("failed-precondition", "Knuddels hat noch keine aktuelle Teamrevision gemeldet. Es wurde nichts geändert. Bitte warte auf den nächsten Status und versuche es erneut.");
      }
      const current = teamSnapshot.exists ? teamSnapshot.data() : { revision: 0, moderators: [], profileRevision: 0, contentRevision: 0, profiles: [] };
      if (!Number.isSafeInteger(current.contentRevision)) throw new HttpsError('failed-precondition', 'Der gespeicherte Teamstand ist unvollständig. Es wurde nichts geändert.');
      if (current.revision !== command.expectedRevision) {
        throw new HttpsError("aborted", "Die Teamliste wurde inzwischen geändert. Bitte lade sie neu.");
      }
      if (current.pendingCommandId) {
        throw new HttpsError("failed-precondition", "Eine Teamänderung wird noch mit Knuddels abgeglichen.");
      }
      const moderators = Array.isArray(current.moderators) ? [...current.moderators] : [];
      const existingIndex = moderators.findIndex((item) => item.nick.toLocaleLowerCase("de") === command.nick.toLocaleLowerCase("de"));
      if (command.operation === "add") {
        if (existingIndex >= 0) throw new HttpsError("already-exists", "Dieser Nick steht bereits in der Teamliste.");
        if (moderators.length >= 50) throw new HttpsError("resource-exhausted", "Die Teamliste ist vollständig.");
        moderators.push({ nick: command.nick });
      } else {
        if (existingIndex < 0) throw new HttpsError("not-found", "Dieser Nick steht nicht in der Teamliste.");
        moderators.splice(existingIndex, 1);
      }
      const now = Timestamp.now();
      transaction.create(ref, { ...command, expectedRevision: knuddelsRevision,
        firebaseRevision: command.expectedRevision + 1, digest,
        changeId: command.commandId, retryCount: 0, state: "pending", createdAt: now, updatedAt: now });
      transaction.create(ownerRef, { uid: actor.uid, createdAt: now });
      const contentRevision = bumpTeam(transaction, db, contentSignal, current.contentRevision);
      // Ein neu angelegter Teamstand enthält sofort die Pflichtfelder der Profilpflege.
      transaction.set(teamRef, { ...(teamSnapshot.exists ? {} : { profiles: [], profileRevision: 0 }), source: "firebase", revision: command.expectedRevision + 1, moderators, contentRevision,
        knuddelsRevision, pendingCommandId: command.commandId,
        knuddelsSyncState: "pending", knuddelsSyncError: null, updatedAt: now }, { merge: true });
      transaction.create(changeRef, { commandIds: [command.commandId], createdAt: now, updatedAt: now });
      return { commandId: command.commandId, state: "pending", firebaseRevision: command.expectedRevision + 1 };
    });
  }

  async function status(request) {
    const actor = await editorCapability(request, "teamProfilesEdit");
    const commandId = request.data?.commandId;
    if (typeof commandId !== "string" || !MODERATOR_COMMAND_ID.test(commandId)) {
      throw new HttpsError("invalid-argument", "Die Auftragskennung ist ungültig.");
    }
    const profileChange = await db.doc(`moderatorChanges/${commandId}`).get();
    if (profileChange.exists && profileChange.data().kind === "profile") {
      const saved = profileChange.data();
      const owner = (await db.doc(`moderatorCommandOwners/${commandId}`).get()).data();
      if (owner?.uid !== actor.uid && !actor.isOwner)
        throw new HttpsError("permission-denied", "Dieser Profilbeleg gehört zu einem anderen Konto.");
      return { state: "applied", resultRevision: saved.resultRevision, profileId: saved.profileId };
    }
    if (!actor.isOwner) throw new HttpsError("permission-denied", "Nur die Verwaltung darf Moderationszulassungen bearbeiten.");
    const snapshot = await db.doc(`moderatorCommands/${commandId}`).get();
    if (!snapshot.exists) return { state: "unknown" };
    const saved = snapshot.data();
    const owner = await db.doc(`moderatorCommandOwners/${commandId}`).get();
    if ((owner.exists ? owner.data().uid : saved.requestedBy) !== actor.uid && actor.role !== "admin") {
      throw new HttpsError("permission-denied", "Dieser Moderatorenauftrag gehört zu einem anderen Konto.");
    }
    const change = await db.doc(`moderatorChanges/${commandId}`).get();
    if (change.exists && Array.isArray(change.data().commandIds)) {
      const attempts = await Promise.all(change.data().commandIds.map(async (id) => {
        const item = await db.doc(`moderatorCommands/${id}`).get();
        return item.exists ? item.data() : { state: "pending" };
      }));
      return attemptStatus(attempts);
    }
    return commandStatus(saved);
  }

  return { submit, status };
}

module.exports = { createModeratorCommands };
