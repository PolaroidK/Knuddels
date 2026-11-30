// Begrenzte Alpha-Beta-Suche über ausschließlich offene Informationen.
HOG.game.createMeisterComputer = function (rules, profiles, random) {
  function value(position, seat) {
    var total = 0, ownMaster, rivalMaster;
    position.board.forEach(function (piece, field) { var owner = piece > 0 ? 0 : 1, sign = owner === seat ? 1 : -1;
      if (!piece) { return; } total += sign * (Math.abs(piece) === 2 ? 1000 : 65);
      total += sign * (4-Math.abs(field%5-2)) * 2;
      if (Math.abs(piece) === 2) { if (owner === seat) { ownMaster = field; } else { rivalMaster = field; } }
    });
    if (ownMaster === undefined) { return -100000; } if (rivalMaster === undefined) { return 100000; }
    total += (seat === 0 ? 4-Math.floor(ownMaster/5) : Math.floor(ownMaster/5)) * 7;
    return total;
  }
  function choose(game, level) {
    var profile = profiles.profile(level), root = game.turnSeat, legal = rules.actions(game), budget = Math.min(250,profile.timeBudgetMs), deadline = Date.now()+budget, nodes = 0;
    var depth = level === 'easy' ? 1 : level === 'medium' ? 3 : 5, best = legal[0], limit = level === 'hard' ? 14000 : 3500;
    function ordered(position) { return rules.actions(position).sort(function (a,b) { return Math.abs(position.board[b.to] || 0)-Math.abs(position.board[a.to] || 0); }); }
    function search(position, remaining, alpha, beta) {
      var maximize = position.turnSeat === root, score = maximize ? -Infinity : Infinity, actions, result, next;
      nodes += 1;
      if (position.winnerSeat !== null && position.winnerSeat !== undefined) { return position.winnerSeat === root ? 100000+remaining : -100000-remaining; }
      if (!remaining || nodes > limit || Date.now() >= deadline) { return value(position,root); }
      actions = ordered(position);
      for (var i = 0; i < actions.length; i += 1) { next = rules.apply(position,actions[i]); result = search(next,remaining-1,alpha,beta); score = maximize ? Math.max(score,result) : Math.min(score,result); if (maximize) { alpha=Math.max(alpha,score); } else { beta=Math.min(beta,score); } if (alpha>=beta) { break; } }
      return score;
    }
    if (level === 'easy' && random.chance(profile.mistakeRate)) { return random.pick(legal); }
    for (var d = 1; d <= depth; d += 1) {
      var score = -Infinity, candidate = best, complete = true;
      ordered(game).forEach(function (action) { var next, result; if (Date.now()>=deadline || nodes>limit) { complete=false; return; } next=rules.apply(game,action); result=search(next,d-1,-Infinity,Infinity); if (result>score) { score=result; candidate=action; } });
      if (complete || d === 1) { best=candidate; } else { break; }
    }
    return best;
  }
  return { choose: choose };
};
