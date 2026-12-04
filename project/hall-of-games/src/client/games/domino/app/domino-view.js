// Rendert ausschließlich öffentliche Informationen und die eigene Hand.
(function () {
  function create(choose) {
    function el(id) { return document.getElementById(id); }
    var board=HogDominoBoard.create(el('chain-viewport'),el('chain-world')),rules=HogDominoRules(HogDominoTiles);
    var result=HogBoardResult.create({board:el('table-shell'),actions:[el('replay')]}),shown='',handButtons={},actors={};
    function hand(state,selected,locked,legal) {
      var focused=document.activeElement && document.activeElement.dataset && document.activeElement.dataset.tile,present={};
      state.hand.forEach(function (id) {
        var button=handButtons[id];present[id]=true;
        if (!button) { button=document.createElement('button');button.type='button';button.className='domino-hand-tile';button.dataset.tile=String(id);button.appendChild(HogDominoImages.image(id));button.onclick=function () { choose(id); };handButtons[id]=button; }
        button.disabled=locked || state.turn!==0 || state.phase!=='active';button.classList.toggle('selected',selected===id);
        button.classList.toggle('playable',legal.some(function (move) { return move.tile===id; }));button.setAttribute('aria-pressed',selected===id?'true':'false');
        button.setAttribute('aria-label','Stein '+HogDominoTiles.label(id));el('hand').insertBefore(button,el('draw-target'));
      });
      Object.keys(handButtons).forEach(function (id) { if (!present[id]) { handButtons[id].remove();delete handButtons[id]; } });
      if (focused!==undefined && handButtons[focused] && !handButtons[focused].disabled && handButtons[focused].focus) { handButtons[focused].focus(); }
    }
    function opponents(state) {
      state.players.forEach(function (player,seat) {
        if (!seat) { return; }var node=actors[seat];
        if (!node) {
          node=document.createElement('div');node.className='domino-opponent';node.dataset.seat=String(seat);
          var avatar=document.createElement('img');avatar.className='domino-avatar';avatar.src=HogAssetUrl('../../assets/figures/full/knuddel-'+player.colour+'.png');avatar.alt='';node.appendChild(avatar);
          var name=document.createElement('strong');name.textContent=player.nick;name.title=player.nick;node.appendChild(name);
          var back=HogDominoImages.image(null,-90,true);back.className='domino-opponent-back';node.appendChild(back);node.appendChild(document.createElement('span'));
          el('opponents').appendChild(node);actors[seat]=node;
        }
        node.querySelector('span').textContent=player.count+' '+(player.count===1?'Stein':'Steine');node.classList.toggle('active',state.phase==='active' && state.turn===seat);
      });
    }
    function render(state,selected,locked,message) {
      var finished=state.phase==='finished',active=!finished && state.turn===0,legal=finished?[]:rules.moves(state.hand,state.chain,state.opening),edge=rules.ends(state.chain);
      el('game').hidden=false;el('status').textContent=message;el('status').hidden=finished && !locked;
      opponents(state);hand(state,selected,locked,legal);board.render(state);
      el('hand-title').textContent='Deine Steine · '+state.hand.length;el('stock-count').textContent='Vorrat · '+state.stockCount;
      el('own-avatar').src=HogAssetUrl('../../assets/figures/full/knuddel-'+state.players[0].colour+'.png');
      el('stock-image').hidden=!state.stockCount;
      ['left','right'].forEach(function (side) {
        var button=el(side+'-end'),opening=!edge;
        button.hidden=finished || opening && side==='right';
        button.textContent=opening?'Startstein legen':(side==='left'?'Linkes':'Rechtes')+' Ende · '+edge[side];
        var can=legal.some(function (move) { return move.tile===selected && move.side===(opening?'start':side); });
        button.disabled=locked || opening && selected===null || selected!==null && (!active || !can);button.classList.toggle('domino-primary',active && selected!==null && can);
        button.setAttribute('aria-label',opening?'Startstein legen':(selected!==null?(side==='left'?'Links':'Rechts')+' an '+edge[side]+' anlegen':(side==='left'?'Linkes':'Rechtes')+' Ende '+edge[side]+' anzeigen'));
      });
      el('draw').hidden=!active || !state.canDraw;el('draw').disabled=locked;el('pass').hidden=!active || !state.canPass;el('pass').disabled=locked;
      el('resign').hidden=finished;el('resign').disabled=locked;el('replay').hidden=!finished;el('replay').disabled=locked;el('selection-clear').hidden=selected===null || finished;el('selection-clear').disabled=locked;
      el('empty-table').hidden=!!state.chain.length;el('scores').hidden=!finished;
      el('pan-help').textContent=finished?'Dominokette verschieben':'Kette verschieben · Enden über die Tasten anzeigen';
      if (finished) {
        el('score-list').textContent='';state.players.forEach(function (p) { var row=document.createElement('div'),name=document.createElement('span'),total=document.createElement('strong');name.textContent=p.nick;total.textContent=p.total+' '+(p.total===1?'Auge':'Augen');row.appendChild(name);row.appendChild(total);el('score-list').appendChild(row); });
      }
      if (finished && !locked && shown!==state.id) {
        shown=state.id;var title=state.outcome==='won'?'Du gewinnst!':state.outcome==='lost'?'Du verlierst':state.outcome==='draw'?'Unentschieden':'Partie beendet';
        var winners=state.winners.map(function (seat) { return state.players[seat].nick; }).join(', ');
        var detail=state.reason==='hand'?winners+' hat die Hand geleert.':'Die Partie wurde aufgegeben.';
        if (state.reason==='blocked') { var total=state.players[state.winners[0]].total;detail='Die Kette ist blockiert. '+(state.winners.length>1?'Unentschieden zwischen '+winners+' mit je ':winners+' gewinnt mit ')+total+' '+(total===1?'Restauge':'Restaugen')+'.'; }
        result.show({title:title,detail:detail});
      } else if (!finished) { result.hide(); }
    }
    return {render:render,board:board,handButton:function (id) { return handButtons[id]; },actor:function (seat) { return actors[seat] && actors[seat].querySelector('.domino-opponent-back'); }};
  }
  window.HogDominoView={create:create};
}());
