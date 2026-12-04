// Orchestriert eine menschliche Sitzung und die gemeinsamen Computer-Timer.
HOG.ui.createDominoEvents=function (match,computer,callbacks) {
  var sessions={},restores={},draining=false,TYPE='hog:domino:state',driver;
  function id(user) { return String(user.getUserId()); }
  function error(session,message) { HOG.core.sendSessionEvent(session,'hog:domino:error',{message:message}); }
  function publish(game,notice,restored) {
    HOG.core.publishSessionState([game.players[0]],[sessions],TYPE,function (player) { return match.snapshot(game,player.id,notice,restored===undefined?restores[player.id]:restored); });
  }
  function advance(game) {
    if (game.phase==='finished') {
      driver.cancel(game);publish(game);
      if (!game.reported) { game.reported=true;callbacks.onFinished(game); }return;
    }
    publish(game);if (game.players[game.current].computer) { driver.schedule(game,{level:game.level}); } else { driver.cancel(game); }
  }
  driver=HOG.core.computerTurns.createDriver({
    isComputerTurn:function (game) { return game.phase==='active' && game.players[game.current].computer; },animationMs:300,
    viewFor:computer.view,chooseMove:function (view,context) { return computer.choose(view,context.level); },
    fallbackMove:function (game) { return computer.choose(computer.view(game),'easy'); },
    applyMove:function (game,move) {
      var action=Object.assign({matchId:game.id,revision:game.turn},move),result=match.act(game,game.current,action);
      if (!result.error) { advance(game); }
    }
  });
  function start(user,input,session) {
    if (draining) { error(session,'Neue Partien sind während der Aktualisierung gesperrt.');return; }
    var options=input || {},count=Number(options.opponents || 1),level=HOG.core.aiLevels.normalize(options.strength),players=[{id:id(user),nick:user.getNick(),colour:options.colour}],result;
    if (['easy','medium','hard'].indexOf(level)<0) { level='medium'; }
    if (Math.floor(count)!==count || count<1 || count>3) { error(session,'Wähle einen bis drei Computergegner.');return; }
    for (var seat=1;seat<=count;seat+=1) { players.push({id:'domino-cpu-'+id(user)+'-'+seat,nick:'Computer',computer:true,level:level}); }
    players=HOG.core.playerColours.assign(players);result=match.start(players,level);
    if (result.error) { error(session,result.error);return; }
    sessions[id(user)]=session;restores[id(user)]=false;HOG.core.openGameTables(result.game,sessions,callbacks.openGame,true);advance(result.game);
  }
  return {startComputer:start,hasGame:function (user) { return !!match.getGame(id(user)); },
    restore:function (user) {
      var game=match.getGame(id(user)),session;if (!game) { return null; }
      restores[id(user)]=true;session=callbacks.openForUser(user,{matchId:game.id,playerCount:game.players.length});
      if (session) { sessions[id(user)]=session;publish(game,'',true); }return session;
    },
    onEventReceived:function (user,type,data,session) {
      var playerId=id(user),game=match.getGame(playerId),result;
      if (!game) { error(session,'Keine Partie verbunden. Öffne Domino über den Katalog.');return; }
      if (HOG.core.viewSessions && !HOG.core.viewSessions.acceptsState(user,TYPE,session,game.id)) { return; }
      if (session) { sessions[playerId]=session; }
      if (type==='hog:domino:connect') { publish(game);return; }
      if (type==='hog:domino:replay') {
        if (game.phase!=='finished') { error(session,'Beende zuerst deine laufende Partie.');return; }
        driver.cancel(game);match.release(playerId);delete sessions[playerId];delete restores[playerId];callbacks.reopenLobby(user);return;
      }
      if (['hog:domino:place','hog:domino:draw','hog:domino:pass'].indexOf(type)>=0) { result=match.action(playerId,Object.assign({},data || {},{type:type.split(':')[2]})); }
      else if (type==='hog:domino:resign') { result=match.resign(playerId,data); }else { return; }
      if (result.error) { error(session,result.error);publish(game); }else { restores[playerId]=false;advance(game); }
    },
    onUserLeft:function (user) { var playerId=id(user),game=match.getGame(playerId);if (game) { driver.cancel(game);if (game.phase==='active') { match.resign(playerId,{matchId:game.id,revision:game.turn}); }match.release(playerId); }delete sessions[playerId];delete restores[playerId]; },
    activeGameCount:match.activeGameCount,drain:function () { draining=true; },
    notifyShutdown:function () { HOG.core.notifyGameShutdown(sessions,match.getGame,function (game) { publish(game,'Die Hall of Games startet gleich neu; diese Partie kann nicht erhalten bleiben.'); }); }};
};
