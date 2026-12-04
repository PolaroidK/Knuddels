// Autoritative Einzel- und Duellpartien mit unabhängigen, gemeinsam gewürfelten Runden.
HOG.game.createNetzMatch=function (rules,scoring,roll,snapshot) {
  var games={},serial=0;
  function get(id) { return games[String(id)] || null; }
  function player(game,id) { return game.players.filter(function (entry) { return entry.id===String(id); })[0]; }
  function record(game,event) { event.seq=++game.eventSeq;game.events.push(event);if (game.events.length>8) { game.events.shift(); } }
  function finish(game,winner,reason) { game.phase='finished';game.winner=winner;game.reason=reason;game.players.forEach(function (p) { p.deadline=null; });record(game,{type:'finish'}); }
  function result(game) {
    var a=game.players[0],b=game.players[1],winner=null;
    game.players.forEach(function (p) { p.score=scoring.score(p.board); });
    if (b) { var delta=a.score.total-b.score.total || b.score.errors-a.score.errors;if (delta) { winner=delta>0?a.id:b.id; } }
    finish(game,winner,'Sieben Runden sind gespielt.');
  }
  function next(game) {
    if (!game.players.every(function (p) { return p.ready; })) { return; }
    if (game.round===7) { result(game);return; }
    game.round+=1;game.dice=roll();game.players.forEach(function (p) { p.used=0;p.ready=false;p.specialRound=false;p.revision+=1; });
    record(game,{type:'round',round:game.round,dice:game.dice.slice()});
  }
  function current(id,action) {
    var game=get(id),p=game && player(game,id);
    if (!game || game.phase!=='active' || !p) { return {error:'Es läuft keine aktive Partie.'}; }
    if (!action || action.matchId!==game.id || action.round!==game.round || action.revision!==p.revision) { return {error:'Der Spielstand hat sich geändert. Wähle dein Teil erneut.'}; }
    if (p.ready) { return {error:'Deine Runde ist bereits abgeschlossen.'}; }
    return {game:game,player:p};
  }
  function start(players,settings) {
    if (!Array.isArray(players) || players.length<1 || players.length>2 || players.some(function (p,i) { return !p || !p.id || get(p.id) || players.some(function (q,j) { return i!==j && String(p.id)===String(q.id); }); })) { return {error:'Für Knuddelnetz werden ein oder zwei freie Spielende benötigt.'}; }
    var game={id:'netz-'+(++serial),phase:'active',round:1,dice:roll(),winner:null,reason:'',events:[],eventSeq:0,timeoutEnabled:!settings || settings.timeout!==false,level:settings && settings.level || 'medium'};
    game.players=players.map(function (p,seat) { return {id:String(p.id),nick:String(p.nick).slice(0,80),computer:!!p.computer,colour:seat?'pink':'turquoise',seat:seat,board:Array(49).fill(null),used:0,specials:[],specialRound:false,ready:false,revision:0,deadline:null,score:null}; });
    game.players.forEach(function (p) { games[p.id]=game; });return {game:game};
  }
  function place(id,action) {
    var found=current(id,action);if (found.error) { return found; }
    var game=found.game,p=found.player,item=rules.available(p,game.dice).filter(function (entry) { return entry.source===action.source; })[0],valid;
    if (!item) { return {error:'Dieses Teil ist bereits verwendet oder nicht mehr verfügbar.'}; }
    valid=rules.check(p.board,item.tile,action.cell,action.rotation,action.mirrored);if (!valid.valid) { return valid; }
    p.board[action.cell]=[item.tile,action.rotation,action.mirrored?1:0,game.round];p.revision+=1;p.score=null;
    if (item.source.charAt(0)==='s') { p.specials.push(item.tile);p.specialRound=true; } else { p.used|=Math.pow(2,Number(item.source.slice(1))); }
    record(game,{type:'place',seat:p.seat,cell:action.cell,tile:item.tile,rotation:action.rotation,mirrored:action.mirrored,source:item.source,round:game.round});return {game:game};
  }
  function ready(id,action) {
    var found=current(id,action);if (found.error) { return found; }var game=found.game,p=found.player;
    if (!rules.canFinish(p,game.dice)) { return {error:'Setze zuerst alle noch legal platzierbaren Würfelteile.'}; }
    p.ready=true;p.deadline=null;p.revision+=1;record(game,{type:'ready',seat:p.seat});next(game);return {game:game};
  }
  function resign(id,reason) {
    var game=get(id);if (!game || game.phase!=='active') { return {error:'Es läuft keine aktive Partie.'}; }
    var other=game.players.filter(function (p) { return p.id!==String(id); })[0];
    finish(game,other?other.id:null,reason || 'Die Partie wurde aufgegeben.');return {game:game};
  }
  return {start:start,getGame:get,place:place,ready:ready,resign:resign,snapshot:snapshot,
    release:function (id) { var game=get(id);if (!game || game.phase!=='finished') { return false; }delete games[String(id)];game.players.forEach(function (p) { if (p.computer && get(p.id)===game) { delete games[p.id]; } });return true; },
    activeGameCount:function () { var ids={};Object.keys(games).forEach(function (id) { var game=games[id];if (game.phase==='active') { ids[game.id]=true; } });return Object.keys(ids).length; },
    player:player,record:record};
};
