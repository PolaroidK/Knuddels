// Verknüpft persönliche Speicherung, Sitzungsprüfung und asynchrone Physikprüfung.
HOG.game.createKatapultProgressController = function (store, verification) {
  var state = HOG.game.HogKatapultProgressState, views = HOG.core.viewSessions;
  function owns(user, session) { return views && views.owns(user, 'game:knuddelkatapult', session, 'practice'); }
  function reply(user, session, data) { if (owns(user, session)) { HOG.core.sendSessionEvent(session, 'hog:knuddelkatapult:progress', data, 9000); } }
  function verify(user, session, proof) {
    return verification.submit(String(user.getUserId()), proof, function (score, failed) {
      try {
        if (failed) { throw new Error('Die Prüfung wurde unterbrochen.'); }
        var progress = store.finish(user, proof, score);
        reply(user, session, { id: proof.id, ok: score !== null, invalid: score === null, score: score, progress: progress });
      } catch (error) { reply(user, session, { id: proof.id, ok: false, error: 'Der Fortschritt konnte noch nicht gespeichert werden. Bitte erneut versuchen.' }); }
    });
  }
  return {
    initial: function (user) {
      try { return { progress: state.snapshot(store.load(user)) }; }
      catch (error) { return { progress: null, progressError: true }; }
    },
    handle: function (user, action, data, session) {
      if (!owns(user, session) || !data || typeof data.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(data.id) || JSON.stringify(data).length > 1000) { return; }
      try {
        var saved = store.load(user), proof;
        if (action === 'connect') {
          if (saved.pending && !verify(user, session, saved.pending)) { throw new Error('Die Prüfung ist ausgelastet.'); }
          reply(user, session, { id: data.id, ok: true, progress: state.snapshot(saved), pending: !!saved.pending });
          return;
        }
        if (action === 'select' && state.hasLevel(data.levelId)) {
          reply(user, session, { id: data.id, ok: true, progress: store.select(user, data.levelId) }); return;
        }
        if (action === 'complete') {
          proof = state.proof(data);
          if (!proof) { throw new Error('Ungültige Wurffolge.'); }
          if (saved.receipt && saved.receipt.id === proof.id) { reply(user, session, { id: data.id, ok: saved.receipt.score !== null, invalid: saved.receipt.score === null, score: saved.receipt.score, progress: state.snapshot(saved) }); return; }
          if (saved.pending && JSON.stringify(saved.pending) !== JSON.stringify(proof)) { throw new Error('Eine andere Wurffolge wartet noch.'); }
          if (!saved.pending) { store.pending(user, proof); }
          if (!verify(user, session, proof)) { throw new Error('Die Prüfung ist ausgelastet.'); }
          reply(user, session, { id: data.id, ok: true, pending: true }); return;
        }
        throw new Error('Unbekannte Speicheraktion.');
      } catch (error) { reply(user, session, { id: data.id, ok: false, error: 'Der Fortschritt konnte noch nicht gespeichert werden. Bitte erneut versuchen.' }); }
    },
    stop: verification.stop
  };
};
