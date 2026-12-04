// Generische MCTS- und Expectimax-Helfer für Zufalls- und Mehrspieler-Spiele.
HOG.core.monteCarlo = (function () {
  function runIsmcts(options) { var profile = options.profile || {}, started = Date.now(), limit = Number(options.timeBudgetMs || profile.timeBudgetMs) || 0, iterations = Number(options.iterations || profile.iterations) || 1, rng = options.rng || ((HOG.core && HOG.core.random && HOG.core.random.next) || function () { return 0.5; }), rootMoves = options.moves(options.view) || [], stats = {}, count = 0, exploration = Number(options.explorationC) || Math.sqrt(2);
    function keyFor(move) { return JSON.stringify(move); }
    function entry(move) { var key = keyFor(move); if (!stats[key]) { stats[key] = { move: move, visits: 0, reward: 0 }; } return stats[key]; }
    function select(moves) { var total = Math.max(1, count), unvisited = moves.filter(function (move) { return !entry(move).visits; }); if (unvisited.length) { return unvisited[Math.floor(rng() * unvisited.length)]; } return moves.slice().sort(function (left, right) { var a = entry(left), b = entry(right), av = a.reward / a.visits + exploration * Math.sqrt(Math.log(total) / a.visits), bv = b.reward / b.visits + exploration * Math.sqrt(Math.log(total) / b.visits); return bv - av; })[0]; }
    rootMoves.forEach(entry);
    while (count < iterations && (!limit || Date.now() - started < limit)) { var state = options.determinize ? options.determinize(options.view, rng) : options.view, moves = options.moves(state) || [], move = select(moves), chosen, next, reward, safety = 0;
      if (move === undefined || move === null) { break; }
      chosen = entry(move); next = options.apply(state, move);
      while (!options.isTerminal(next) && safety < 1000) { moves = options.moves(next) || []; if (!moves.length) { break; } next = options.apply(next, options.rolloutPolicy ? options.rolloutPolicy(next, moves, rng) : moves[Math.floor(rng() * moves.length)]); safety += 1; }
      reward = options.reward(next, options.seat); chosen.visits += 1; chosen.reward += reward; count += 1;
    }
    var ranked = Object.keys(stats).map(function (key) { var item = stats[key]; return { move: item.move, visits: item.visits, value: item.visits ? item.reward / item.visits : -Infinity }; }).sort(function (a, b) { return b.value - a.value || b.visits - a.visits; }); if (profile.mistakeRate && ranked.length > 1 && rng() < profile.mistakeRate) { return { move: ranked[Math.floor(rng() * ranked.length)].move, stats: ranked }; } return { move: ranked.length ? ranked[0].move : null, stats: ranked };
  }
  // Rhino 1.9.1 führt die KI ohne native asynchrone Unterstützung aus.
  function ismcts(options) { return runIsmcts(options); }
  function expectimax(options) { function walk(state, depth) { var terminal = options.isTerminal && options.isTerminal(state), moves, chances; if (!depth || terminal) { return options.evaluate(state); } chances = options.chances ? options.chances(state) : null; if (chances && chances.length) { return chances.reduce(function (sum, chance) { return sum + chance.probability * walk(options.apply(state, chance.outcome), depth - 1); }, 0); } moves = options.moves(state) || []; return moves.reduce(function (best, move) { return Math.max(best, walk(options.apply(state, move), depth - 1)); }, -Infinity); } var moves = options.moves(options.state) || [], best = moves.map(function (move) { return { move: move, score: walk(options.apply(options.state, move), options.depth - 1) }; }).sort(function (a, b) { return b.score - a.score; })[0]; return best || { move: null, score: 0 }; }
  return { ismcts: ismcts, expectimax: expectimax };
}());
