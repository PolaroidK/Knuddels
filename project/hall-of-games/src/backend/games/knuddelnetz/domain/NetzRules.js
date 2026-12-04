// Verfügbare Würfel und Spezialstücke; ein Rundenende darf keinen spielbaren Würfel auslassen.
(function (root) {
function create(tiles,placement) {
  function available(player,dice,specials) {
    var result=[];
    if (player.ready) { return result; }
    dice.forEach(function (value,index) { if (!(player.used & Math.pow(2,index))) { result.push({source:'d'+index,tile:tiles.face(index,value)}); } });
    if (specials!==false && !player.specialRound && player.specials.length<3) {
      tiles.specials.forEach(function (id) { if (player.specials.indexOf(id)<0) { result.push({source:'s'+id,tile:id}); } });
    }
    return result;
  }
  function moves(player,dice,specials) {
    return available(player,dice,specials).reduce(function (all,item) {
      return all.concat(placement.moves(player.board,item.tile).map(function (move) { move.source=item.source;return move; }));
    },[]);
  }
  function canFinish(player,dice) { return !available(player,dice,false).some(function (item) { return placement.moves(player.board,item.tile).length>0; }); }
  return {available:available,moves:moves,canFinish:canFinish,check:placement.check};
}
if (root.HOG) { root.HOG.game.createNetzRules=create; } else { root.HogNetzRules=create; }
}(typeof window!=='undefined'?window:this));
