// Plant Knuddelcode-Versuche ausschließlich aus öffentlich sichtbaren Hinweisen.
HOG.game.createKnuddelcodeComputer = function (rules, random) {
  var colors = rules.colors(), all = [], roll = random && random.next || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function build(prefix) { if (prefix.length === rules.codeLength) { all.push(prefix); return; } colors.forEach(function (color) { build(prefix.concat([color])); }); }
  function same(first, second) { return first.join('|') === second.join('|'); }
  function candidates(history) { return all.filter(function (code) { return history.every(function (entry) { var hint = rules.feedback(code, entry.code); return hint.exact === entry.feedback.exact && hint.colors === entry.feedback.colors; }); }); }
  function guess(history, level) { var pool = candidates(history), normalized = HOG.core.aiLevels.normalize(level), start = ['red', 'red', 'orange', 'orange'], sample, best, worst, item, groups;
    if (!history.length && normalized === 'hard') { return start; }
    if (normalized === 'easy' && roll() < HOG.core.aiLevels.profile(level).mistakeRate) { return all[Math.floor(roll() * all.length)].slice(); }
    if (normalized !== 'hard') { return (pool[Math.floor(roll() * pool.length)] || all[0]).slice(); }
    sample = pool.length > 180 ? pool.filter(function (_, index) { return index % Math.ceil(pool.length / 180) === 0; }) : pool;
    sample.forEach(function (candidate) { groups = {}; pool.forEach(function (secret) { var hint = rules.feedback(secret, candidate), key = hint.exact + ':' + hint.colors; groups[key] = (groups[key] || 0) + 1; }); worst = Math.max.apply(null, Object.keys(groups).map(function (key) { return groups[key]; })); if (!best || worst < best.worst || (worst === best.worst && pool.some(function (code) { return same(code, candidate); }) && !pool.some(function (code) { return same(code, best.code); }))) { best = { code: candidate, worst: worst }; } });
    return (best ? best.code : pool[0] || all[0]).slice();
  }
  build([]);
  return { chooseSecret: function () { return all[Math.floor(roll() * all.length)].slice(); }, chooseGuess: guess };
};
