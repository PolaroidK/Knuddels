// Reine Regeln der bestätigten Variante: einmal ziehen, danach gegebenenfalls passen.
(function (root) {
  function create(tiles) {
    function ends(chain) { return chain.length?{left:chain[0].left,right:chain[chain.length-1].right}:null; }
    function moves(hand,chain,opening) {
      var edge=ends(chain),result=[];
      hand.forEach(function (id) {
        var tile=tiles.get(id);if (!tile) { return; }
        if (!edge) { if (id===opening) { result.push({tile:id,side:'start'}); }return; }
        ['left','right'].forEach(function (side) { if (tile.a===edge[side] || tile.b===edge[side]) { result.push({tile:id,side:side}); } });
      });return result;
    }
    function opening(players) {
      var best=null,weight=-1;
      players.forEach(function (player,seat) { player.hand.forEach(function (id) {
        var tile=tiles.get(id),rank=(tile.a===tile.b?1000:0)+(tile.a+tile.b)*10+tile.b;
        if (rank>weight) { weight=rank;best={seat:seat,tile:id}; }
      }); });return best;
    }
    function placed(id,side,chain,seat,serial) {
      var tile=tiles.get(id),edge=ends(chain),a=tile.a,b=tile.b,swap=edge && (side==='left'?b!==edge.left:a!==edge.right);
      return {id:serial,tile:id,left:swap?b:a,right:swap?a:b,seat:seat};
    }
    function options(game,seat) {
      var active=game.phase==='active' && game.current===seat,hand=game.players[seat].hand,legal=active?moves(hand,game.chain,game.opening.tile):[];
      return {moves:legal,canDraw:active && !legal.length && !game.drawn && game.stock.length>0,
        canPass:active && !legal.length && (game.drawn || !game.stock.length)};
    }
    return {ends:ends,moves:moves,opening:opening,placed:placed,options:options,
      total:function (hand) { return hand.reduce(function (sum,id) { return sum+tiles.total(id); },0); }};
  }
  if (root.HOG) { root.HOG.game.createDominoRules=create; } else { root.HogDominoRules=create; }
}(typeof window!=='undefined'?window:this));
