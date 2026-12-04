// Bewertet alle legalen Knack-Tauschmöglichkeiten, ohne den Spielzustand zu verändern.
HOG.game.createKnackComputer = function (random) {
  var scoring = HOG.game.createKnackScoring(), roll = random || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; });
  function level(value) { return HOG.core && HOG.core.aiLevels ? HOG.core.aiLevels.normalize(value) : 'medium'; }
  function mistakes(value) { return HOG.core && HOG.core.aiLevels ? HOG.core.aiLevels.profile(value).mistakeRate : .1; }
  function score(hand) { return scoring.value(hand); }
  function plan(game, selectedLevel) {
    var bot = game && game.players[game.players.map(function (entry) { return entry.id; }).indexOf(game.turn)], best, all;
    var profile = { mistakeRate: mistakes(selectedLevel || bot && bot.level) };
    if (!bot || !bot.computer || game.phase !== 'active') { return null; }
    best = { type: 'push', value: score(bot.hand) };
    bot.hand.forEach(function (own) { game.table.forEach(function (table) { var hand = bot.hand.slice(); hand[hand.indexOf(own)] = table, candidate = { type: 'swap', handId: own.id, tableId: table.id, value: score(hand) }; if (candidate.value > best.value) { best = candidate; } }); });
    all = { type: 'all', value: score(game.table) }; if (all.value > best.value) { best = all; }
    if (level(selectedLevel || bot.level) === 'easy' && roll() < profile.mistakeRate) { return [{ type: 'push' }, { type: 'all' }, { type: 'knock' }][Math.floor(roll() * 3)]; }
    if (best.type === 'push' && !game.knocker && (best.value >= (level(selectedLevel || bot.level) === 'hard' ? 25 : 27) || (best.value >= 24 && roll() < .12))) { return { type: 'knock' }; }
    return best;
  }
  return { plan: plan };
};
