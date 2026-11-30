// Wählt Knuffeln-Züge nur aus dem persönlichen, sichtbaren Spielstand.
HOG.game.createKnuffelnComputer = function (rules, random) {
  var average = { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18, 'three-kind': 20, 'four-kind': 12, 'full-house': 12, 'small-straight': 18, 'large-straight': 14, chance: 22, knuffeln: 4 }, roll = random && random.next || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function profile(level) { return HOG.core.aiLevels.profile(level); }
  function bestCategory(view) { return Object.keys(view.candidates).sort(function (left, right) { return (view.candidates[right] - average[right]) - (view.candidates[left] - average[left]); })[0] || null; }
  function legacyKeep(dice) { var counts = [0, 0, 0, 0, 0, 0, 0], best = 0, face = 0, pairs = [], run = [], longest = [], keep = [], value, index;
    dice.forEach(function (die) { counts[die] += 1; });
    for (value = 1; value <= 6; value += 1) { if (counts[value] >= best && counts[value] > 0) { best = counts[value]; face = value; } if (counts[value] === 2) { pairs.push(value); } if (counts[value] > 0) { run.push(value); if (run.length > longest.length) { longest = run.slice(); } } else { run = []; } }
    function indexes(values, single) { var seen = {}, result = []; dice.forEach(function (die, position) { if (values.indexOf(die) !== -1 && !(single && seen[die])) { seen[die] = true; result.push(position); } }); return result; }
    if (best === 5 || longest.length === 5 || (best === 3 && pairs.length === 1)) { return [0, 1, 2, 3, 4]; }
    if (longest.length === 4) { return indexes(longest, true); }
    if (best >= 3) { return indexes([face], false); }
    if (pairs.length === 2) { return indexes(pairs, false); }
    if (best === 2) { return indexes([face], false); }
    if (longest.length === 3) { return indexes(longest, true); }
    for (index = 0; index < dice.length; index += 1) { if (dice[index] === face) { keep.push(index); break; } }
    return keep;
  }
  function projectedScore(view, held) { var dice = view.dice, open = Object.keys(view.candidates), missing = [], total = 0, rolls = 0, values = [1, 2, 3, 4, 5, 6]; dice.forEach(function (_, index) { if (held.indexOf(index) < 0) { missing.push(index); } });
    function fill(position, result) { var category;
      if (position === missing.length) { category = open.reduce(function (best, id) { return rules.score(id, result) > rules.score(best, result) ? id : best; }, open[0]); total += rules.score(category, result); rolls += 1; return; }
      values.forEach(function (value) { var next = result.slice(); next[missing[position]] = value; fill(position + 1, next); });
    }
    fill(0, dice.slice()); return rolls ? total / rolls : Math.max.apply(null, open.map(function (id) { return rules.score(id, dice); }));
  }
  function hardKeep(view, level) { var mask, held = legacyKeep(view.dice), score = projectedScore(view, held), best = { held: held, score: score }, limit = Date.now() + Math.max(20, profile(level).timeBudgetMs || 100); for (mask = 0; mask < 32 && Date.now() < limit; mask += 1) { held = []; view.dice.forEach(function (_, index) { if (mask & (1 << index)) { held.push(index); } }); score = projectedScore(view, held); if (score > best.score) { best = { held: held, score: score }; } } return best.held; }
  return {
    chooseKeep: function (view, level) { var normalized = HOG.core.aiLevels.normalize(level); if (normalized === 'easy' && roll() < profile(level).mistakeRate) { return view.dice.map(function (_, index) { return index; }).filter(function () { return roll() < .5; }); } return normalized === 'hard' ? hardKeep(view, level) : legacyKeep(view.dice); },
    chooseCategory: function (view, level) { var choices = Object.keys(view.candidates), chosen = bestCategory(view); if (HOG.core.aiLevels.normalize(level) === 'easy' && choices.length && roll() < profile(level).mistakeRate) { return choices[Math.floor(roll() * choices.length)]; } return chosen; }
  };
};
