// Wählt beim Computergegner sichere Würfel und entscheidet über das Risiko.
HOG.game.createKnuddelzehnComputer = function (random) {
  var roll = random && random.next || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  return { plan: function (entry, rules, level, opponent) { var indexes = rules.scoringIndexes(entry.dice || []), points = rules.selection(entry.dice || [], indexes).points, normalized = HOG.core.aiLevels.normalize(level || entry.level), threshold = normalized === 'easy' ? (roll() < HOG.core.aiLevels.profile(level || entry.level).mistakeRate ? 1100 : 600) : normalized === 'hard' ? Math.max(450, 850 - (opponent && opponent.total > entry.total ? 180 : 0)) : 750, bank = entry.pot + points >= threshold || entry.total + entry.pot + points >= 9000; return { indexes: indexes, bank: bank }; } };
};
