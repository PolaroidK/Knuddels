// Führt eine zeitlich begrenzte, spielunabhängige Negamax-Suche aus.
HOG.core.boardSearch = (function () {
  var WIN = 1000000, TIMEOUT = { timeout: true };
  function now() { return Date.now ? Date.now() : new Date().getTime(); }
  function maximumDepth(depth) { return Array.isArray(depth) ? Number(depth[depth.length - 1]) : Number(depth); }
  function ordered(options, state, moves) {
    var result = options.order ? options.order(state, moves.slice()) : moves.slice();
    if (!Array.isArray(result)) { return moves.slice(); }
    result = result.filter(function (move, index) { return moves.indexOf(move) !== -1 && result.indexOf(move) === index; });
    moves.forEach(function (move) { if (result.indexOf(move) === -1) { result.push(move); } });
    return result;
  }
  function nextPlayer(options, state, player) {
    if (options.nextPlayer) { return options.nextPlayer(state, player); }
    if (state && state.currentPlayer !== undefined) { return state.currentPlayer; }
    if (state && state.turn !== undefined) { return state.turn; }
    return options.opponent ? options.opponent(player) : player;
  }
  function terminalScore(options, state, player, ply) {
    var terminal = options.isTerminal(state), score, winner;
    if (!terminal) { return null; }
    if (typeof terminal === 'number') { score = terminal; }
    else if (terminal && typeof terminal.score === 'number') { score = terminal.score; }
    else {
      winner = terminal && terminal.winner;
      if (winner !== undefined && winner !== null) { score = winner === player ? 1 : -1; }
      else { score = options.evaluate(state, player); }
    }
    if (score > 0) { return WIN - ply; }
    if (score < 0) { return -WIN + ply; }
    return 0;
  }
  function chooseTie(candidates, randomize, random) { return randomize && candidates.length > 1 ? (random || HOG.core.random).pick(candidates) : candidates[0]; }
  function searchSync(options) {
    var start = now(), budget = Math.max(0, Number(options.timeBudgetMs) || 0), deadline = start + budget, maxDepth = Math.max(1, Math.floor(maximumDepth(options.depth) || 1)), rootMoves = ordered(options, options.state, options.moves(options.state)), completed = { move: rootMoves[0] || null, score: 0, depth: 0 }, table = {}, limit = Math.max(0, Number(options.memory) || 0), depth;
    function checkTime() { if (now() >= deadline) { throw TIMEOUT; } }
    function cacheKey(state, player, remaining) { return options.key ? options.key(state, player, remaining) : null; }
    function quiescence(state, alpha, beta, player, ply, remaining) {
      var stand = options.evaluate(state, player), captures, index, child, next, score;
      checkTime();
      if (!remaining || !options.quiescenceMoves) { return stand; }
      captures = ordered(options, state, options.quiescenceMoves(state));
      for (index = 0; index < captures.length; index += 1) {
        child = options.apply(state, captures[index]); next = nextPlayer(options, child, player);
        score = (next === player ? 1 : -1) * quiescence(child, next === player ? alpha : -beta, next === player ? beta : -alpha, next, ply + 1, remaining - 1);
        if (score > stand) { stand = score; }
        if (stand > alpha) { alpha = stand; }
        if (alpha >= beta) { break; }
      }
      return stand;
    }
    function negamax(state, remaining, alpha, beta, player, ply) {
      var terminal, moves, best = -Infinity, index, move, child, score, key, originalAlpha = alpha, next;
      checkTime();
      terminal = terminalScore(options, state, player, ply);
      if (terminal !== null) { return terminal; }
      if (!remaining) { return quiescence(state, alpha, beta, player, ply, Number(options.quiescenceDepth) || 0); }
      key = cacheKey(state, player, remaining);
      if (key && Object.prototype.hasOwnProperty.call(table, key)) { return table[key]; }
      moves = ordered(options, state, options.moves(state));
      if (!moves.length) { return 0; }
      for (index = 0; index < moves.length; index += 1) {
        checkTime(); move = moves[index]; child = options.apply(state, move); next = nextPlayer(options, child, player);
        score = (next === player ? 1 : -1) * negamax(child, remaining - 1, next === player ? alpha : -beta, next === player ? beta : -alpha, next, ply + 1);
        if (score > best) { best = score; }
        if (best > alpha) { alpha = best; }
        if (alpha >= beta) { break; }
      }
      if (key && alpha < beta && alpha === best && originalAlpha !== alpha && Object.keys(table).length < limit) { table[key] = best; }
      return best;
    }
    function searchDepth(targetDepth) {
      var best = -Infinity, ties = [], index, move, child, score, next;
      rootMoves.forEach(function (candidate) {
        checkTime(); child = options.apply(options.state, candidate); next = nextPlayer(options, child, options.player);
        score = (next === options.player ? 1 : -1) * negamax(child, targetDepth - 1, -Infinity, Infinity, next, 1);
        if (score > best) { best = score; ties = [candidate]; }
        else if (score === best) { ties.push(candidate); }
      });
      return { move: chooseTie(ties, options.randomizeTies, options.random), score: best, depth: targetDepth };
    }
    if (!rootMoves.length) { return completed; }
    for (depth = 1; depth <= maxDepth; depth += 1) {
      try { completed = searchDepth(depth); }
      catch (error) { if (error === TIMEOUT) { break; } throw error; }
      if (now() >= deadline) { break; }
    }
    return completed;
  }
  // Rhino 1.9.1 hat keine native asynchrone API. Die Suche bleibt deshalb immer
  // synchron; timeBudgetMs begrenzt ihre Laufzeit auch ohne Arbeitsfenster.
  function search(options) { return searchSync(options); }
  return { search: search };
}());

HOG.core.searchBoard = HOG.core.boardSearch.search;
