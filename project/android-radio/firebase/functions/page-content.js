const { createHash } = require('node:crypto');
const { pageContent, publicPage, revisions } = require('./content-contract');
function createPageContent({ db, Timestamp, HttpsError, authorize }) {
  return async request => {
    const actor = await authorize(request);
    const data = request.data;
    let content;
    try {
      if (!data || Object.keys(data).some(key => !['commandId','pageId','expectedRevision','content'].includes(key)) ||
          !/^[a-zA-Z0-9_-]{16,80}$/.test(data.commandId || '') || !Number.isSafeInteger(data.expectedRevision) || data.expectedRevision < 0) throw new Error('Bitte prüfe die Anfrage.');
      content = pageContent(data.pageId, data.content);
    } catch (error) { throw new HttpsError('invalid-argument', error.message); }
    const digest = createHash('sha256').update(JSON.stringify({ pageId: data.pageId, expectedRevision: data.expectedRevision, content })).digest('hex');
    const receipt = db.doc(`editorialContentCommands/${data.commandId}`), page = db.doc(`editorialContent/${data.pageId}`), signal = db.doc('publicContent/revisions');
    return db.runTransaction(async tx => {
      const [prior, stored, changed] = await Promise.all([receipt,page,signal].map(ref => tx.get(ref)));
      if (prior.exists) {
        const old = prior.data();
        if (old.uid !== actor.uid || old.digest !== digest) throw new HttpsError('already-exists', 'Diese Auftragskennung ist bereits anders verwendet worden.');
        return { saved: true, pageId: data.pageId, revision: old.revision, replayed: true };
      }
      let current, rev;
      try { current = publicPage(data.pageId, stored.exists ? stored.data() : null); rev = revisions(changed.exists ? changed.data() : {}); }
      catch { throw new HttpsError('failed-precondition', 'Der gespeicherte Inhalt konnte nicht geprüft werden.'); }
      if (current.revision !== data.expectedRevision) throw new HttpsError('aborted', 'Diese Texte wurden inzwischen geändert. Bitte verwirf deinen Entwurf und lade den aktuellen Stand.');
      if (rev.pages[data.pageId] > current.revision) throw new HttpsError('failed-precondition', 'Das Änderungssignal stimmt nicht mit dem Inhalt überein.');
      const revision = current.revision + 1;
      if (!Number.isSafeInteger(revision)) throw new HttpsError('resource-exhausted', 'Die Inhaltsrevision ist ausgeschöpft.');
      tx.set(page, { ...content, revision, updatedAt: Timestamp.now() });
      tx.set(signal, { schemaVersion: 1, pages: { ...rev.pages, [data.pageId]: revision }, team: rev.team });
      tx.create(receipt, { uid: actor.uid, digest, revision, createdAt: Timestamp.now() });
      return { saved: true, pageId: data.pageId, revision, replayed: false };
    });
  };
}
function bumpTeam(tx, db, snapshot, minimum = 0) {
  const signal = revisions(snapshot.exists ? snapshot.data() : {});
  const team = Math.max(signal.team, minimum) + 1;
  if (!Number.isSafeInteger(team)) throw new Error('Die Teamrevision ist ausgeschöpft.');
  tx.set(db.doc('publicContent/revisions'), { ...signal, team });
  return team;
}
module.exports = { createPageContent, bumpTeam };
