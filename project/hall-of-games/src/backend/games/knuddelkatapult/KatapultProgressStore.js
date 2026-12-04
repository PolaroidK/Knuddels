// Persönlicher Knuddels-Speicher; niemals Ranglisten- oder Auszahlungsdaten schreiben.
HOG.game.createKatapultProgressStore = function () {
  var key = 'hog:knuddelkatapult:progress:v1', state = HOG.game.HogKatapultProgressState;
  function load(user) { return state.normalize(user.getPersistence().getObject(key, {})); }
  function save(user, value) {
    if (JSON.stringify(value).length > 9000) { throw new Error('Der Spielstand ist zu groß.'); }
    user.getPersistence().setObject(key, value); return state.snapshot(value);
  }
  return {
    load: load,
    select: function (user, id) { var value = load(user); value.currentLevel = id; return save(user, value); },
    pending: function (user, proof) { var value = load(user); value.pending = proof; save(user, value); },
    finish: function (user, proof, score) {
      var value = load(user), levels = HOG.game.HogKatapultLevelCatalog.list(), definition = HOG.game.HogKatapultLevelCatalog.get(proof.levelId);
      if (!value.pending || value.pending.id !== proof.id) { return state.snapshot(value); }
      if (score !== null) {
        value.scores[proof.levelId] = Math.max(value.scores[proof.levelId] || 0, score);
        if (value.currentLevel === proof.levelId && levels[definition.number]) { value.currentLevel = levels[definition.number].id; }
      }
      value.pending = null; value.receipt = { id: proof.id, score: score }; return save(user, value);
    }
  };
};
