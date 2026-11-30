// Entscheidet nur die Würfelablage des Computergegners.
HOG.game.createKnuddelpokerComputer = function (random) {
  var roll = random && random.next || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function keep(dice) { var counts = [0, 0, 0, 0, 0, 0, 0], face = 0, best = 0, indexes = []; dice.forEach(function (value) { counts[value] += 1; }); for (var value = 6; value >= 1; value -= 1) { if (counts[value] >= best) { best = counts[value]; face = value; } }
    dice.forEach(function (value, index) { if (value === face) { indexes.push(index); } }); return indexes;
  }
  return { plan: function (entry, rules, level) { var hand = entry.dice.length ? rules.evaluate(entry.dice) : null, normalized = HOG.core.aiLevels.normalize(level || entry.level), held; if (!entry.rolls) { return { type: 'roll', held: [] }; } held = keep(entry.dice); if (normalized === 'easy' && roll() < HOG.core.aiLevels.profile(level || entry.level).mistakeRate) { held = entry.dice.map(function (_, index) { return index; }).filter(function () { return roll() > .5; }); } if (entry.rolls >= 3 || hand.points >= (normalized === 'hard' ? 4 : 5)) { return { type: 'bank' }; } return { type: 'roll', held: held }; } };
};
