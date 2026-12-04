// Das öffentliche Journal wird erst nach der dazugehörigen Bewegung übernommen.
(function () {
  function apply(state,event) {
    if (event.type==='place') {
      if (event.side==='left') { state.chain.unshift(event.piece); } else { state.chain.push(event.piece); }
      state.players[event.seat].count-=1;
      if (event.seat===0) { state.hand=state.hand.filter(function (id) { return id!==event.piece.tile; }); }
    }
    if (event.type==='draw') { state.players[event.seat].count+=1;state.stockCount-=1;if (event.seat===0) { state.hand.push(event.tile); } }
  }
  window.HogDominoProjection={apply:apply};
}());
