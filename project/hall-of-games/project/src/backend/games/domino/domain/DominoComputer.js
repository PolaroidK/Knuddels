// Planung sieht die eigene Hand, ausgelegte Steine und öffentliche Fehlfarben; keine fremde Hand.
HOG.game.createDominoComputer=function (tiles,rules,levels,random) {
  function view(game) {
    return {hand:game.players[game.current].hand.slice(),chain:game.chain.slice(),opening:game.opening.tile,
      nextCount:game.players[(game.current+1)%game.players.length].hand.length,nextVoids:game.voids[(game.current+1)%game.players.length].slice(),
      canDraw:rules.options(game,game.current).canDraw};
  }
  function strength(state,move) {
    var tile=tiles.get(move.tile),remaining=state.hand.filter(function (id) { return id!==move.tile; }),chain=state.chain.slice(),piece=rules.placed(move.tile,move.side,chain,0,0);
    if (move.side==='left') { chain.unshift(piece); } else { chain.push(piece); }
    var edge=rules.ends(chain),freedom=rules.moves(remaining,chain,null).length;
    return {score:tiles.total(move.tile)*3+(tile.a===tile.b?4:0)+freedom*2,edge:edge,remaining:remaining};
  }
  function expectedBlock(state,edge) {
    var known=state.hand.concat(state.chain.map(function (piece) { return piece.tile; }));
    var pool=tiles.list().filter(function (tile) { return known.indexOf(tile.id)<0 && state.nextVoids.indexOf(tile.a)<0 && state.nextVoids.indexOf(tile.b)<0; });
    var hits=pool.filter(function (tile) { return tile.a===edge.left || tile.b===edge.left || tile.a===edge.right || tile.b===edge.right; }).length;
    if (!pool.length) { return 0; }var miss=Math.max(0,1-hits/pool.length);return Math.pow(miss,state.nextCount)*(state.nextCount<=2?35:12);
  }
  function choose(state,level) {
    var legal=rules.moves(state.hand,state.chain,state.opening),profile=levels.profile(level),selected=levels.normalize(level);
    if (!legal.length) { return {type:state.canDraw?'draw':'pass'}; }
    if (selected==='easy' && random.chance(profile.mistakeRate)) { var any=random.pick(legal);return {type:'place',tile:any.tile,side:any.side}; }
    var ranked=legal.map(function (move) {
      var value=strength(state,move),score=value.score;
      if (selected==='hard') {
        score+=expectedBlock(state,value.edge);
        if (value.remaining.length) { score-=Math.min.apply(Math,value.remaining.map(function (id) { var t=tiles.get(id);return t.a===value.edge.left || t.b===value.edge.left || t.a===value.edge.right || t.b===value.edge.right?0:tiles.total(id); })); }
      }
      return {move:move,score:score};
    }).sort(function (a,b) { return b.score-a.score || a.move.tile-b.move.tile || (a.move.side==='left'?-1:1); });
    return {type:'place',tile:ranked[0].move.tile,side:ranked[0].move.side};
  }
  return {view:view,choose:choose};
};
