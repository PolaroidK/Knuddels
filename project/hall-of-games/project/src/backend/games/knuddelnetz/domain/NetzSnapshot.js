// Kleine ansichtsspezifische Zustände. Beide Netze sind offen; keine Aktionslisten im Transport.
HOG.game.createNetzSnapshot=function (scoring,rules) {
  return function (game,id,notice) {
    return {id:game.id,phase:game.phase,round:game.round,dice:game.dice.slice(),you:game.players[0].id===String(id)?0:1,
      winner:game.winner===null?null:game.winner===String(id)?'you':'opponent',reason:game.reason,notice:notice || '',
      players:game.players.map(function (p) {
        p.score=p.score || scoring.score(p.board);
        return {nick:p.nick,computer:p.computer,colour:p.colour,board:p.board.map(function (tile) { return tile && tile.slice(); }),used:p.used,specials:p.specials.slice(),specialRound:p.specialRound,ready:p.ready,revision:p.revision,deadline:p.deadline,
          score:p.score,canFinish:game.phase==='active' && !p.ready && rules.canFinish(p,game.dice)};
      }),eventSeq:game.eventSeq,events:game.events.slice(-8)};
  };
};
