// Nur eigene Steine werden veröffentlicht; Journale geben keine fremden Ziehungen preis.
HOG.game.createDominoSnapshot=function (rules) {
  return function (game,id,notice,restored) {
    var own=game.players[0],options=rules.options(game,0),finished=game.phase==='finished',won=game.winners.indexOf(0)>=0;
    return {id:game.id,phase:game.phase,turn:game.current,revision:game.turn,you:0,hand:own.hand.slice(),chain:game.chain.slice(),stockCount:game.stock.length,
      opening:!game.chain.length && game.current===0?game.opening.tile:null,canDraw:options.canDraw,canPass:options.canPass,drawn:game.drawn,
      players:game.players.map(function (p) { return {nick:p.nick,colour:p.colour,computer:p.computer,count:p.hand.length,total:finished?rules.total(p.hand):null}; }),
      winners:game.winners.slice(),reason:game.reason,outcome:!finished || game.reason==='resigned'?'':won?(game.winners.length===1?'won':'draw'):'lost',
      notice:notice || '',restored:!!restored,eventSeq:game.eventSeq,events:game.events.map(function (event) {
        var copy={};Object.keys(event).forEach(function (key) { if (key!=='tile' || event.seat===0) { copy[key]=event[key]; } });return copy;
      })};
  };
};
