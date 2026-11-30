// Kleine, versionierte Spielstände; unbekannte Level und beschädigte Werte werden nicht übernommen.
(function (root) {
  function level(id) { return root.HogKatapultLevelCatalog.list().some(function (item) { return item.id === id; }); }
  function proof(value) {
    if (!value || typeof value.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value.id) || !level(value.levelId) || !Array.isArray(value.shots)) { return null; }
    var definition = root.HogKatapultLevelCatalog.get(value.levelId);
    if (!value.shots.length || value.shots.length > definition.throws) { return null; }
    var previous = -1;
    if (!value.shots.every(function (shot) {
      if (!Array.isArray(shot) || shot.length !== 4 || !shot.every(function (number) { return typeof number === 'number' && isFinite(number); })) { return false; }
      var valid = shot[0] >= 5 && shot[0] <= 70 && shot[1] >= 15 && shot[1] <= 100 && shot[2] === Math.floor(shot[2]) && shot[2] > previous && shot[2] <= 15552000 && Math.abs(shot[3] - (360 + shot[2]) / 180) < 0.001;
      previous = shot[2]; return valid;
    })) { return null; }
    return { id: value.id, levelId: value.levelId, shots: value.shots.map(function (shot) { return shot.slice(); }) };
  }
  function normalize(value) {
    var source = value && value.version === 1 ? value : {}, scores = {}, levels = root.HogKatapultLevelCatalog.list();
    levels.forEach(function (item) {
      var score = source.scores && source.scores[item.id], definition = root.HogKatapultLevelCatalog.get(item.id);
      var maximum = definition.targets * 1000 + definition.pieces.length * 150 + definition.throws * 500;
      if (typeof score === 'number' && isFinite(score) && Math.floor(score) === score && score >= item.targets * 1000 && score <= maximum) { scores[item.id] = score; }
    });
    return { version: 1, currentLevel: level(source.currentLevel) ? source.currentLevel : levels[0].id,
      scores: scores, pending: proof(source.pending), receipt: source.receipt && typeof source.receipt.id === 'string' ? { id: source.receipt.id.slice(0, 80), score: typeof source.receipt.score === 'number' && isFinite(source.receipt.score) ? source.receipt.score : null } : null };
  }
  function snapshot(value) { var state = normalize(value); return { version: 1, currentLevel: state.currentLevel, scores: state.scores }; }
  root.HogKatapultProgressState = { normalize: normalize, snapshot: snapshot, proof: proof, hasLevel: level };
}(typeof window === 'undefined' ? HOG.game : window));
