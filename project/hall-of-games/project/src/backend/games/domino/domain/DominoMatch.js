// Autoritative Einzelpartien mit verdeckten Händen und revisionsgebundenen Aktionen.
HOG.game.createDominoMatch=function (tiles,rules,random,snapshot) {
  var games={},serial=0;
  function record(game,event) { event.seq=++game.eventSeq;game.events.push(event);if (game.events.length>8) { game.events.shift(); }game.turn+=1; }
  function finish(game,reason,winners) {
    game.phase='finished';game.reason=reason;game.winners=winners || [];
    game.winner=game.winners.length===1?game.players[game.winners[0]].id:null;
    record(game,{type:'finish'});
  }
  function advance(game) { game.current=(game.current+1)%game.players.length;game.drawn=false; }
  function start(players,level) {
    if (!players || players.length<2 || players.length>4 || players[0].computer || players.slice(1).some(function (p) { return !p.computer; }) || games[String(players[0].id)]) { return {error:'Für Domino werden ein Mensch und ein bis drei freie Computerplätze benötigt.'}; }
    var stock=random.shuffle(tiles.list().map(function (tile) { return tile.id; })),count=players.length===2?7:5;
    var game={id:'domino-'+(++serial),phase:'active',level:level,players:[],stock:stock,chain:[],events:[],eventSeq:0,turn:0,current:0,drawn:false,passes:0,winners:[],winner:null,reason:'',voids:[]};
    players.forEach(function (p,seat) { game.players.push({id:String(p.id),nick:String(p.nick).slice(0,80),computer:!!p.computer,colour:p.colour,level:p.level,hand:stock.splice(0,count)});game.voids[seat]=[]; });
    game.opening=rules.opening(game.players);game.current=game.opening.seat;games[game.players[0].id]=game;return {game:game};
  }
  function act(game,seat,action) {
    if (!game || game.phase!=='active') { return {error:'Es läuft keine aktive Partie.'}; }
    if (seat!==game.current) { return {error:'Du bist gerade nicht am Zug.'}; }
    if (!action || action.matchId!==game.id || action.revision!==game.turn) { return {error:'Der Spielstand hat sich geändert. Wähle deinen Stein erneut.'}; }
    var options=rules.options(game,seat),player=game.players[seat],event,move;
    if (action.type==='place') {
      move=options.moves.filter(function (entry) { return entry.tile===action.tile && entry.side===action.side; })[0];
      if (!move) { return {error:'Dieser Stein passt nicht an das gewählte Ende.'}; }
      event=rules.placed(move.tile,move.side,game.chain,seat,game.eventSeq+1);
      player.hand.splice(player.hand.indexOf(move.tile),1);
      if (move.side==='left') { game.chain.unshift(event); } else { game.chain.push(event); }
      game.passes=0;record(game,{type:'place',seat:seat,side:move.side,piece:event});
      if (!player.hand.length) { finish(game,'hand',[seat]); } else { advance(game); }
    } else if (action.type==='draw') {
      if (!options.canDraw) { return {error:'Du darfst nur ohne passenden Stein einmal ziehen.'}; }
      var tile=game.stock.pop();player.hand.push(tile);game.drawn=true;game.voids[seat]=[];record(game,{type:'draw',seat:seat,tile:tile});
    } else if (action.type==='pass') {
      if (!options.canPass) { return {error:options.moves.length?'Du hast einen passenden Stein.':'Ziehe zuerst genau einen Stein.'}; }
      var edge=rules.ends(game.chain);game.voids[seat]=edge?[edge.left,edge.right]:[];
      game.passes+=1;record(game,{type:'pass',seat:seat});advance(game);
      if (!game.stock.length && game.passes>=game.players.length) {
        var sums=game.players.map(function (p) { return rules.total(p.hand); }),least=Math.min.apply(Math,sums);
        finish(game,'blocked',sums.map(function (sum,index) { return sum===least?index:-1; }).filter(function (index) { return index>=0; }));
      }
    } else { return {error:'Diese Domino-Aktion ist nicht bekannt.'}; }
    return {game:game};
  }
  function get(id) { return games[String(id)] || null; }
  return {start:start,getGame:get,act:act,snapshot:snapshot,
    action:function (id,input) { return act(get(id),0,input); },
    resign:function (id,input) { var game=get(id);if (!game || game.phase!=='active' || !input || input.matchId!==game.id || input.revision!==game.turn) { return {error:'Die Partie ist nicht mehr aktuell.'}; }finish(game,'resigned',[]);return {game:game}; },
    release:function (id) { var game=get(id);if (!game || game.phase!=='finished') { return false; }delete games[String(id)];return true; },
    activeGameCount:function () { return Object.keys(games).filter(function (id) { return games[id].phase==='active'; }).length; }};
};
