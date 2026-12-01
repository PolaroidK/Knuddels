const { createHash, randomUUID } = require('node:crypto');

function createScheduleStore({ db, Timestamp, HttpsError, identity }) {
  const freshId = () => `mw_${randomUUID().replaceAll('-', '')}`;
  const matches = (week, entry, id) => String(entry.id) === id ||
    (Number.isInteger(entry.id) && entry.id > 0 && `mw_${week.replaceAll('-', '')}_${entry.id}` === id);
  function current(snapshot) {
    const value = snapshot.exists && snapshot.data().source === 'firebase' ? snapshot.data() : { revision: 0, entries: [] };
    if (!Number.isSafeInteger(value.revision) || value.revision < 0 || !Array.isArray(value.entries)) {
      throw new HttpsError('failed-precondition', 'Der gespeicherte Sendeplan ist unvollständig. Es wurde nichts geändert.');
    }
    return value;
  }
  return async function save(command, actor, targetWeek, existingTransaction = null) {
    const moving = command.operation === 'save' && !!command.id && targetWeek !== command.week;
    if (command.operation === 'save' && targetWeek !== command.week && !moving) {
      throw new HttpsError('invalid-argument', 'Für eine neue Sendung muss zuerst die passende Woche ausgewählt werden.');
    }
    if (command.id?.startsWith('autodj_')) throw new HttpsError('invalid-argument', 'Automatische freie Zeiten werden aus dem Sendeplan ergänzt.');
    if (command.operation === 'save' && command.entry.timing === 'fixed' && command.entry.start === command.entry.end) {
      throw new HttpsError('invalid-argument', 'Beginn und Ende müssen einen gültigen Zeitraum bilden.');
    }
    const entryId = moving ? freshId() : command.id || freshId();
    const normalized = { ...command }; delete normalized.commandId;
    const digest = createHash('sha256').update(JSON.stringify(normalized), 'utf8').digest('hex');
    const receiptRef = db.doc(`scheduleChanges/${command.commandId}`);
    const ownerRef = db.doc(`scheduleCommandOwners/${command.commandId}`);
    const sourceRef = db.doc(`publicSchedules/${command.week}`), targetRef = db.doc(`publicSchedules/${targetWeek}`);
    const entryRef = db.doc(`scheduleEntryIds/${entryId}`), oldRef = command.id ? db.doc(`scheduleEntryIds/${command.id}`) : entryRef;
    const execute = async transaction => {
      const ownIdentity = actor.ownOnly ? await identity.read(actor.uid, transaction, actor.ownCapability || 'scheduleOwnEdit') : null;
      const [receipt, owner, sourceSnapshot, targetSnapshot, entrySnapshot, oldSnapshot] = await Promise.all([
        receiptRef, ownerRef, sourceRef, targetRef, entryRef, oldRef,
      ].map(ref => transaction.get(ref)));
      const prior = receipt.exists && receipt.data().delivery === 'public-json' ? receipt.data() : null;
      if (prior) {
        if (owner.data()?.uid !== actor.uid || prior.digest !== digest) {
          throw new HttpsError('already-exists', 'Diese Speicherkennung ist bereits vergeben.');
        }
        return { ...prior.result, replayed: true };
      }
      if (receipt.exists || owner.exists) throw new HttpsError('already-exists', 'Diese Speicherkennung ist bereits vergeben.');
      const source = current(sourceSnapshot), target = moving ? current(targetSnapshot) : source;
      if (source.revision !== command.expectedRevision) throw new HttpsError('aborted', 'Der Sendeplan wurde inzwischen geändert. Bitte lade ihn neu.');
      const sourceEntries = [...source.entries], targetEntries = moving ? [...target.entries] : sourceEntries;
      const index = command.id ? sourceEntries.findIndex(entry => matches(command.week, entry, command.id)) : -1;
      if (ownIdentity) {
        const ownNick = value => typeof value === 'string' && value.trim().normalize('NFC').toLowerCase() === ownIdentity.normalizedNick;
        if (command.id && (index < 0 || !ownNick(sourceEntries[index].moderator)))
          throw new HttpsError('permission-denied', 'Du darfst nur deine eigenen Sendungen bearbeiten.');
        if (command.operation === 'save' && (command.entry.kind !== 'live' || !ownNick(command.entry.nick)))
          throw new HttpsError('permission-denied', 'Eine eigene Sendung muss deinem Moderationsnick zugeordnet bleiben.');
      }
      const old = oldSnapshot.exists ? oldSnapshot.data() : null;
      if (old?.state === 'active' && old.week !== command.week) throw new HttpsError('failed-precondition', 'Diese Eintrags-ID gehört zu einer anderen Woche.');
      if (command.operation === 'save' && old?.state === 'deleted') throw new HttpsError('failed-precondition', 'Diese Eintrags-ID wurde bereits gelöscht und kann nicht wiederverwendet werden.');
      if (command.operation === 'save' && command.id && index < 0) throw new HttpsError('not-found', 'Die Sendung ist nicht mehr im Sendeplan vorhanden.');
      if (moving && entrySnapshot.exists) throw new HttpsError('already-exists', 'Die neue Eintragskennung ist bereits vergeben.');
      if (command.operation === 'delete') { if (index >= 0) sourceEntries.splice(index, 1); }
      else {
        const saved = { id: entryId, date: command.entry.date, start: command.entry.start, end: command.entry.end,
          until: null, kind: command.entry.kind, timing: command.entry.timing, week: targetWeek,
          topic: command.entry.topic, moderator: command.entry.nick };
        if (moving) { sourceEntries.splice(index, 1); targetEntries.push(saved); }
        else if (index >= 0) sourceEntries[index] = saved;
        else sourceEntries.push(saved);
      }
      if (sourceEntries.length > 200 || targetEntries.length > 200) throw new HttpsError('resource-exhausted', 'Der Sendeplan dieser Woche ist vollständig.');
      const now = Timestamp.now();
      const plan = (week, revision, entries) => ({ source: 'firebase', week, revision, entries, scheduleDelivery: 'public-json',
        pendingCommandId: null, knuddelsSyncState: null, knuddelsSyncError: null, updatedAt: now });
      transaction.set(sourceRef, plan(command.week, source.revision + 1, sourceEntries));
      if (moving) transaction.set(targetRef, plan(targetWeek, target.revision + 1, targetEntries));
      if (command.operation === 'delete' || moving) transaction.set(oldRef, { state: 'deleted', week: command.week, deletedAt: now }, { merge: true });
      if (command.operation === 'save') transaction.set(entryRef, { state: 'active', week: targetWeek,
        createdAt: moving ? now : old?.createdAt || now, updatedAt: now }, { merge: true });
      const result = { commandId: command.commandId, saved: true, state: 'applied', delivery: 'public-json',
        firebaseRevision: source.revision + 1, resultMessage: 'Sendeplan gespeichert.',
        ...(moving ? { movedToWeek: targetWeek, newEntryId: entryId, targetRevision: target.revision + 1 } : {}) };
      transaction.create(receiptRef, { delivery: 'public-json', digest, state: 'applied', result, createdAt: now });
      transaction.create(ownerRef, { uid: actor.uid, createdAt: now });
      return { ...result, replayed: false };
    };
    return existingTransaction ? execute(existingTransaction) : db.runTransaction(execute);
  };
}
module.exports = { createScheduleStore };
