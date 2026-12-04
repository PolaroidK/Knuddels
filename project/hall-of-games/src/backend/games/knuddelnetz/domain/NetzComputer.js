// Bewertet echte Anschlussfolgen; die Stufen verwenden den gemeinsamen HOG-KI-Vertrag.
HOG.game.createNetzComputer=function (rules,scoring,geometry,levels,random) {
  function merit(board,move,level) {
    var copy=board.slice(),connections=0,freedom=0;
    copy[move.cell]=[move.tile,move.rotation,move.mirrored?1:0,1];
    var score=scoring.quick(copy);
    for (var edge=0;edge<4;edge+=1) { var next=geometry.neighbor(move.cell,edge);if (next<0 || board[next]) { connections+=1; } else { freedom+=1; } }
    var centre=geometry.centre(move.cell)?1:0,special=move.source.charAt(0)==='s'?3:0;
    return score.networks*3+score.centres*(level==='easy'?1:2)-score.errors*(level==='hard'?2.3:1.5)+connections+centre+freedom*.08-special;
  }
  function choose(game,p,level) {
    var selected=levels.normalize(level),profile=levels.profile(level),moves=rules.moves(p,game.dice),regular=moves.filter(function (m) { return m.source.charAt(0)==='d'; }),base=scoring.quick(p.board).total;
    if (!moves.length) { return {ready:true}; }
    if (regular.length && random.chance(profile.mistakeRate)) { return random.pick(regular); }
    var candidates=moves.map(function (move) { return {move:move,value:merit(p.board,move,selected)}; });
    candidates.sort(function (a,b) { return b.value-a.value; });
    if (!regular.length) {
      if (candidates[0].value<base+5) { return {ready:true}; }
    }
    if (selected==='hard') {
      candidates.slice(0,5).forEach(function (entry) {
        var board=p.board.slice();board[entry.move.cell]=[entry.move.tile,entry.move.rotation,entry.move.mirrored?1:0,game.round];
        var next={board:board,ready:false,used:p.used,specials:p.specials.slice(),specialRound:p.specialRound};
        if (entry.move.source.charAt(0)==='d') { next.used|=Math.pow(2,Number(entry.move.source.slice(1))); } else { next.specials.push(entry.move.tile);next.specialRound=true; }
        var following=rules.moves(next,game.dice,false),top=-Infinity;
        following.forEach(function (move) { top=Math.max(top,merit(board,move,selected)); });
        if (isFinite(top)) { entry.value+=top*.35; }
      });candidates.sort(function (a,b) { return b.value-a.value; });
    }
    return candidates[0].move;
  }
  return {choose:choose};
};
