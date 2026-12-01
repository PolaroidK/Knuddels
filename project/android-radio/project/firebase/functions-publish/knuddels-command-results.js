// Knuddels-Auftragsweg: gemeldete Sendeplan- und Teamrevisionen übernehmen sowie
// Quittungen und offene Aufträge der Moderatoren-Nickpflege verarbeiten.
// Sendeplanänderungen speichert Firebase direkt (public-json); es gibt keine Sendeplanaufträge an Knuddels.
const crypto = require("node:crypto");

const RETRY_MESSAGE = "Knuddels meldete einen Revisionskonflikt. Ein einmaliger neuer Versuch läuft.";
const KNOWN_REASONS = ["revision_conflict", "validation", "business_rule"];

function currentRevision(current, incoming) {
  return Number.isInteger(current) && current >= 0 ? Math.max(current, incoming) : incoming;
}

function knownReason(reason) {
  return KNOWN_REASONS.includes(reason) ? reason : null;
}

function createKnuddelsCommandResults({ db, Timestamp }) {
  async function saveScheduleRevision(item) {
    if (!Number.isInteger(item.revision) || item.revision < 0) return;
    const ref = db.doc(`knuddelsRevisions/schedule-${item.week}`);
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(ref);
      if (current.exists && Number.isInteger(current.data().revision) && current.data().revision > item.revision) return;
      transaction.set(ref, { revision: item.revision, observedAt: Timestamp.now() }, { merge: true });
    });
  }

  async function saveModeratorRevision(revision) {
    if (!Number.isInteger(revision) || revision < 0) return;
    const ref = db.doc("knuddelsRevisions/team");
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(ref);
      if (current.exists && Number.isInteger(current.data().revision) && current.data().revision > revision) return;
      transaction.set(ref, { revision, observedAt: Timestamp.now() }, { merge: true });
    });
  }

  async function applyModeratorResults(results) {
    for (const result of results) {
      const ref = db.doc(`moderatorCommands/${result.commandId}`);
      const retryCommandId = crypto.randomUUID().replaceAll("-", "");
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) return;
        const command = snapshot.data();
        const sourceRef = db.doc("editorialTeam/current");
        const rootRef = db.doc(`moderatorCommands/${command.changeId || command.commandId}`);
        const changeRef = db.doc(`moderatorChanges/${command.changeId || command.commandId}`);
        const source = await transaction.get(sourceRef);
        const ownerRef = db.doc(`moderatorCommandOwners/${result.commandId}`);
        const ownerSnapshot = await transaction.get(ownerRef);
        const changeSnapshot = await transaction.get(changeRef);
        const revisionRef = db.doc("knuddelsRevisions/team");
        const revisionSnapshot = await transaction.get(revisionRef);
        const now = Timestamp.now();
        if (result.revision !== null && (!revisionSnapshot.exists || !Number.isInteger(revisionSnapshot.data().revision) ||
            revisionSnapshot.data().revision <= result.revision)) {
          transaction.set(revisionRef, { revision: result.revision, observedAt: now }, { merge: true });
        }
        if (command.state !== "pending") return;

        const isCurrent = source.exists && source.data().pendingCommandId === result.commandId;
        const canRetry = isCurrent && result.state === "rejected" && result.reason === "revision_conflict" &&
          result.revision !== null && (command.retryCount || 0) < 1;
        if (canRetry) {
          const remoteRevision = currentRevision(revisionSnapshot.exists ? revisionSnapshot.data().revision : null, result.revision);
          const retried = { ...command, commandId: retryCommandId, changeId: command.changeId || command.commandId,
            retryCount: (command.retryCount || 0) + 1, expectedRevision: remoteRevision,
            state: "pending", retryOf: result.commandId, createdAt: now, updatedAt: now };
          delete retried.resultRevision;
          delete retried.resultReason;
          delete retried.resultMessage;
          transaction.create(db.doc(`moderatorCommands/${retryCommandId}`), retried);
          transaction.set(db.doc(`moderatorCommandOwners/${retryCommandId}`),
            { ...(ownerSnapshot.exists && typeof ownerSnapshot.data().uid === "string" ? { uid: ownerSnapshot.data().uid } : {}), createdAt: now }, { merge: true });
          if (changeSnapshot.exists && Array.isArray(changeSnapshot.data().commandIds)) {
            transaction.set(changeRef, { commandIds: [...new Set([...changeSnapshot.data().commandIds, retryCommandId])], updatedAt: now }, { merge: true });
          }
          transaction.set(ref, { state: "retrying", retryCommandId, resultRevision: result.revision,
            resultReason: "revision_conflict", resultMessage: RETRY_MESSAGE, updatedAt: now }, { merge: true });
          if (rootRef.path !== ref.path) transaction.set(rootRef, { state: "retrying", retryCommandId,
            resultRevision: result.revision, resultReason: "revision_conflict", resultMessage: RETRY_MESSAGE, updatedAt: now }, { merge: true });
          transaction.set(sourceRef, { pendingCommandId: retryCommandId, knuddelsSyncState: "pending",
            knuddelsSyncError: null, knuddelsRevision: remoteRevision, updatedAt: now }, { merge: true });
        } else if (isCurrent) {
          const message = result.state === "applied" ? "Knuddels hat die Änderung übernommen."
            : result.reason === "revision_conflict" && result.revision === null
              ? "Knuddels lehnte die Änderung ab; eine aktuelle Revision fehlt. Bitte später erneut prüfen."
              : "Knuddels hat die Änderung abgelehnt. Die Firebase-Teamliste bleibt gespeichert; bitte prüfe den Eintrag.";
          transaction.set(ref, { state: result.state, resultRevision: result.revision,
            resultReason: knownReason(result.reason), resultMessage: message, updatedAt: now }, { merge: true });
          if (rootRef.path !== ref.path) transaction.set(rootRef, { state: result.state, resultRevision: result.revision,
            resultReason: knownReason(result.reason), resultMessage: message, updatedAt: now }, { merge: true });
          if (changeSnapshot.exists) transaction.set(changeRef, { state: result.state, updatedAt: now }, { merge: true });
          transaction.set(sourceRef, { pendingCommandId: null, knuddelsSyncState: result.state,
            knuddelsSyncError: result.state === "rejected" ? message : null,
            ...(result.revision === null ? {} : { knuddelsRevision: currentRevision(revisionSnapshot.data()?.revision, result.revision) }),
            knuddelsSyncedAt: now, updatedAt: now }, { merge: true });
        } else {
          transaction.set(ref, { state: "superseded", resultRevision: result.revision,
            resultReason: knownReason(result.reason), resultMessage: "Durch eine neuere Änderung ersetzt.", updatedAt: now }, { merge: true });
        }
      });
    }
  }

  async function pendingModeratorCommands() {
    const query = await db.collection("moderatorCommands").where("state", "==", "pending").orderBy("createdAt", "asc").limit(50).get();
    for (const document of query.docs) {
      const data = document.data();
      const source = await db.doc("editorialTeam/current").get();
      if (!source.exists || source.data().pendingCommandId !== document.id) continue;
      return [{ commandId: document.id, operation: data.operation, expectedRevision: data.expectedRevision,
        nick: data.nick }];
    }
    return [];
  }

  return { saveScheduleRevision, saveModeratorRevision, applyModeratorResults, pendingModeratorCommands };
}

module.exports = { createKnuddelsCommandResults };
