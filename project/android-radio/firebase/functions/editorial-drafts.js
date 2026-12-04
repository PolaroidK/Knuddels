"use strict";

const { createHash } = require("node:crypto");

// Die Fachadapter validieren Nutzdaten und führen die Veröffentlichung innerhalb
// derselben Transaktion aus. Direkter Firestore-Zugriff durch Clients ist nicht nötig.
function createEditorialDrafts({ db, Timestamp, HttpsError, adapters, authorizeList }) {
  const idPattern = /^[a-zA-Z0-9_-]{16,80}$/;
  function invalid() { throw new HttpsError("invalid-argument", "Bitte prüfe den Entwurf."); }
  function adapterFor(kind) {
    const adapter = typeof kind === "string" && Object.hasOwn(adapters, kind) ? adapters[kind] : null;
    if (!adapter) invalid();
    return adapter;
  }
  function user(request) {
    const uid = request.auth?.uid;
    if (!uid || request.auth.token?.email_verified !== true)
      throw new HttpsError("unauthenticated", "Bitte melde dich mit einem bestätigten Konto an.");
    return uid;
  }
  function keys(value, allowed) {
    return value && typeof value === "object" && !Array.isArray(value) &&
      Object.keys(value).length === allowed.length && allowed.every(key => Object.hasOwn(value, key));
  }
  async function submit(request) {
    const uid = user(request), data = request.data;
    if (!keys(data, ["id", "kind", "payload"]) || !idPattern.test(data.id || "")) invalid();
    const adapter = adapterFor(data.kind);
    const payload = adapter.validate(data.payload);
    const canonical = JSON.stringify({ kind: data.kind, payload });
    const digest = createHash("sha256").update(canonical).digest("hex");
    const ref = db.doc(`editorialDrafts/${data.id}`);
    await adapter.authorizeSubmit(uid,payload,null);
    const prepared = adapter.prepare ? await adapter.prepare(payload) : payload;
    // Große Profilbilder werden vom Fachadapter gesondert gespeichert.
    if (Buffer.byteLength(JSON.stringify(prepared), 'utf8') > 900_000) {
      if(adapter.cleanupPrepared) await adapter.cleanupPrepared(prepared);
      throw new HttpsError('resource-exhausted', 'Der Entwurf ist zu groß.');
    }
    let result;
    try { result=await db.runTransaction(async tx => {
      // Auch Wiederholungen prüfen die aktuelle Freigabe, bevor Entwurfsdaten bestätigt werden.
      await adapter.authorizeSubmit(uid, payload, tx);
      const snapshot = await tx.get(ref);
      if (snapshot.exists) {
        const previous = snapshot.data();
        if (previous.uid !== uid || previous.digest !== digest)
          throw new HttpsError("already-exists", "Diese Entwurfskennung wird bereits verwendet.");
        return { id: data.id, state: previous.state, replayed: true };
      }
      tx.create(ref, { uid, kind: data.kind, payload: prepared, digest, state: "pending", createdAt: Timestamp.now() });
      return { id: data.id, state: "pending", replayed: false };
    }); } catch(error) {
      if(adapter.cleanupPrepared) {
        try { const saved=await ref.get(); if(!saved.exists || saved.data()?.digest!==digest) await adapter.cleanupPrepared(prepared); } catch { /* Bei unklarem Stand nichts löschen. */ }
      }
      throw error;
    }
    if(result.replayed && adapter.cleanupPrepared) await adapter.cleanupPrepared(prepared);
    return result;
  }
  async function decide(request) {
    const uid = user(request), data = request.data;
    if (!keys(data, ["id", "decision"]) || !idPattern.test(data.id || "") || !["approve", "reject"].includes(data.decision)) invalid();
    const ref = db.doc(`editorialDrafts/${data.id}`);
    const result=await db.runTransaction(async tx => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists) throw new HttpsError("not-found", "Dieser Entwurf ist nicht mehr vorhanden.");
      const draft = snapshot.data(), adapter = adapterFor(draft.kind);
      const payload = adapter.validateStored ? adapter.validateStored(draft.payload) : adapter.validate(draft.payload);
      await adapter.authorizeReview(uid, payload, tx);
      if (draft.state !== "pending") {
        if (draft.state === (data.decision === "approve" ? "approved" : "rejected") && draft.reviewedBy === uid)
          return { id: data.id, state: draft.state, replayed: true, cleanup:draft.cleanup || null, kind:draft.kind, payload };
        throw new HttpsError("failed-precondition", "Dieser Entwurf wurde bereits bearbeitet.");
      }
      let cleanup = null;
      if (data.decision === "approve") {
        await adapter.authorizeSubmit(draft.uid, payload, tx);
        cleanup = await adapter.apply(payload, draft.uid, tx) || null;
      }
      const state = data.decision === "approve" ? "approved" : "rejected";
      tx.update(ref, { state, reviewedBy: uid, reviewedAt: Timestamp.now(), cleanup });
      return { id: data.id, state, replayed: false, cleanup, kind:draft.kind, payload };
    });
    if(result.kind) {
      const adapter=adapterFor(result.kind);
      if(result.state==='rejected' && adapter.cleanupPrepared) await adapter.cleanupPrepared(result.payload);
      if(result.cleanup && adapter.cleanupAfterApproval) await adapter.cleanupAfterApproval(result.cleanup);
    }
    return { id:result.id, state:result.state, replayed:result.replayed };
  }
  async function list(request) {
    const uid=user(request);
    if(authorizeList)await authorizeList(uid);
    const data=request.data;
    if (!keys(data, data?.cursor===undefined?[]:['cursor']) || data.cursor!==undefined && !idPattern.test(data.cursor)) invalid();
    let query=db.collection('editorialDrafts').where('state','==','pending').orderBy('__name__','asc');
    if(data.cursor)query=query.startAfter(data.cursor);
    const snapshot=await query.limit(50).get();
    const items=[];
    for(const doc of snapshot.docs) {
      const draft=doc.data();
      if (!Object.hasOwn(adapters,draft.kind)) continue;
      const adapter=adapters[draft.kind];
      let canReview=false;
      try { await adapter.authorizeReview(uid,draft.payload,null); canReview=true; }
      catch(error) { if(error.code!=='permission-denied') throw error; }
      if(draft.uid===uid && !canReview) {
        try { await adapter.authorizeSubmit(uid,draft.payload,null); }
        catch(error) { if(['permission-denied','failed-precondition'].includes(error.code)) continue; throw error; }
      } else if(!canReview) continue;
      const context=adapter.describe?await adapter.describe(draft.payload):null;
      items.push({id:doc.id,kind:draft.kind,payload:draft.payload,own:draft.uid===uid,canReview,...(context?{context}:{})});
    }
    return { items, nextCursor:snapshot.docs.length===50?snapshot.docs.at(-1).id:null };
  }
  return { submit, decide, list };
}

module.exports = { createEditorialDrafts };
