"use strict";
const { pageContent, publicPage, revisions } = require('./content-contract');
const { PAGE_KEYS, PAGE_DRAFT_KEYS } = require('./permissions');

function createPageReview({ db, Timestamp, HttpsError, permissions }) {
  function validate(value) {
    try {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'content,expectedRevision,pageId' ||
          !Object.hasOwn(PAGE_KEYS,value.pageId) || !Number.isSafeInteger(value.expectedRevision) || value.expectedRevision < 0)
        throw new Error('Bitte prüfe den Seitenentwurf.');
      return { pageId:value.pageId, expectedRevision:value.expectedRevision, content:pageContent(value.pageId,value.content) };
    } catch (error) { throw new HttpsError('invalid-argument',error.message); }
  }
  async function authorizeSubmit(uid, payload, tx) {
    const rights=await permissions.get(uid,tx);
    if (!rights[PAGE_DRAFT_KEYS[payload.pageId]] && !rights[PAGE_KEYS[payload.pageId]])
      throw new HttpsError('permission-denied','Für diesen Seitenentwurf ist dein Konto nicht freigegeben.');
  }
  async function authorizeReview(uid, payload, tx) {
    const rights=await permissions.get(uid,tx);
    if (!rights[PAGE_KEYS[payload.pageId]]) throw new HttpsError('permission-denied','Für die Freigabe dieser Seite ist dein Konto nicht freigegeben.');
  }
  async function apply(payload, author, tx) {
    const page=db.doc('editorialContent/'+payload.pageId), signal=db.doc('publicContent/revisions');
    const [stored, changed]=await Promise.all([tx.get(page),tx.get(signal)]);
    let current, rev;
    try { current=publicPage(payload.pageId,stored.exists?stored.data():null); rev=revisions(changed.exists?changed.data():{}); }
    catch { throw new HttpsError('failed-precondition','Der gespeicherte Inhalt konnte nicht geprüft werden.'); }
    if(current.revision!==payload.expectedRevision) throw new HttpsError('aborted','Die Seite wurde inzwischen geändert. Bitte den Entwurf erneut bearbeiten.');
    if(rev.pages[payload.pageId]>current.revision) throw new HttpsError('failed-precondition','Das Änderungssignal stimmt nicht mit dem Inhalt überein.');
    const revision=current.revision+1;
    if(!Number.isSafeInteger(revision)) throw new HttpsError('resource-exhausted','Die Inhaltsrevision ist ausgeschöpft.');
    tx.set(page,{...payload.content,revision,updatedAt:Timestamp.now()});
    tx.set(signal,{schemaVersion:1,pages:{...rev.pages,[payload.pageId]:revision},team:rev.team});
  }
  async function describe(payload) {
    const snapshot=await db.doc('editorialContent/'+payload.pageId).get();
    try { return {revision:publicPage(payload.pageId,snapshot.exists?snapshot.data():null).revision}; }
    catch { throw new HttpsError('failed-precondition','Der gespeicherte Inhalt konnte nicht geprüft werden.'); }
  }
  return {validate,authorizeSubmit,authorizeReview,apply,describe};
}
module.exports={createPageReview};
