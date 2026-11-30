// Sitzungstransport, unabhängige Entscheidungszeiten und sichtbare Computeraktionen.
HOG.ui.createNetzEvents=function (match,computer,callbacks) {
  var sessions={},timers={},draining=false,TYPE='hog:netz:state',driver,TURN_MS=30000;
  function id(user) { return String(user.getUserId()); }
  function send(session,type,data) { return HOG.core.sendSessionEvent(session,type,data); }
  function publish(game,notice) {
    HOG.core.publishSessionState(game.players.filter(function (p) { return !p.computer && match.getGame(p.id)===game; }),[sessions],TYPE,function (p) { return match.snapshot(game,p.id,notice); });
  }
  function cancelClock(p) { if (timers[p.id]) { clearTimeout(timers[p.id]);delete timers[p.id]; } }
  function clock(game,p) {
    cancelClock(p);
    if (game.phase!=='active' || p.ready || p.computer || !game.timeoutEnabled) { p.deadline=null;return; }
    if (!p.deadline) { p.deadline=Date.now()+TURN_MS+650; }
    timers[p.id]=setTimeout(function () { if (game.phase==='active' && !p.ready) { match.resign(p.id,'Die Entscheidungszeit ist abgelaufen.');advance(game); } },Math.max(1,p.deadline-Date.now()));
    if (timers[p.id].unref) { timers[p.id].unref(); }
  }
  function pendingComputer(game) { return game.players.filter(function (p) { return p.computer && !p.ready; })[0]; }
  function advance(game,notice) {
    game.players.forEach(function (p) { clock(game,p); });
    if (game.phase==='finished') {
      driver.cancel(game);publish(game,notice);
      if (!game.reported) { game.reported=true;callbacks.onFinished(game); }return;
    }
    var p=pendingComputer(game),stamp=p && game.round+':'+p.revision;
    publish(game,notice);
    if (!p) { driver.cancel(game);game.cpuStamp=null;return; }
    if (game.cpuStamp!==stamp) { game.cpuStamp=stamp;game.turn=p.id+':'+stamp;driver.schedule(game); }
  }
  driver=HOG.core.computerTurns.createDriver({
    isComputerTurn:function (game) { return game.phase==='active' && !!pendingComputer(game); },animationMs:300,
    chooseMove:function (game) { return computer.choose(game,pendingComputer(game),game.level); },
    fallbackMove:function () { return {ready:true}; },
    applyMove:function (game,move) {
      var p=pendingComputer(game);if (!p) { return; }
      var input=Object.assign({matchId:game.id,round:game.round,revision:p.revision},move),result=move.ready?match.ready(p.id,input):match.place(p.id,input);
      if (result.error) { return; }advance(game);
    }
  });
  function begin(players,settings,incoming) {
    if (draining) { return {error:'Neue Partien sind während der Aktualisierung gesperrt.'}; }
    var options=settings || {},configuration={timeout:options.timeout,level:HOG.core.aiLevels.normalize(options.level || options.options && options.options.level)},result=match.start(players,configuration);
    if (result.error) { return result; }
    result.game.players.forEach(function (p,seat) { if (!p.computer) { sessions[p.id]=incoming[seat]; } });
    HOG.core.openGameTables(result.game,sessions,callbacks.openGame,true);advance(result.game);return result;
  }
  function restore(user) {
    var game=match.getGame(id(user)),session;if (!game) { return null; }
    session=callbacks.openForUser(user,{matchId:game.id,playerCount:game.players.length});if (!session) { return null; }
    sessions[id(user)]=session;publish(game);return session;
  }
  return {
    startFromLobby:function (entry,incoming) { return begin(entry.players,entry.settings,incoming); },
    startSingle:function (user,settings,session,solo) {
      var players=[{id:id(user),nick:user.getNick()}];
      if (!solo) { players.push({id:'netz-bot-'+id(user),nick:HOG.core.computerNames.pick(settings.level),computer:true}); }
      var result=begin(players,settings,[session]);if (result.error) { send(session,'hog:netz:error',{message:result.error}); }return result;
    },
    restore:restore,hasGame:function (user) { return !!match.getGame(id(user)); },
    onEventReceived:function (user,type,data,session) {
      var playerId=id(user),game=match.getGame(playerId),result;
      if (!game) { send(session,'hog:netz:error',{message:'Keine Partie verbunden. Öffne Knuddelnetz über den Katalog.'});return; }
      if (HOG.core.viewSessions && !HOG.core.viewSessions.acceptsState(user,TYPE,session,game.id)) { return; }
      if (session) { sessions[playerId]=session; }
      if (type==='hog:netz:connect') { publish(game);return; }
      if (type==='hog:netz:replay') {
        if (game.phase!=='finished') { send(session,'hog:netz:error',{message:'Beende zuerst deine laufende Partie.'});return; }
        delete sessions[playerId];match.release(playerId);callbacks.reopenLobby(user);return;
      }
      if (type==='hog:netz:place') { result=match.place(playerId,data); }
      else if (type==='hog:netz:ready') { result=match.ready(playerId,data); }
      else if (type==='hog:netz:resign') { result=match.resign(playerId); }else { return; }
      if (result.error) { send(session,'hog:netz:error',{message:result.error});publish(game); }
      else { match.player(game,playerId).deadline=null;advance(game); }
    },
    onUserLeft:function (user) {
      var playerId=id(user),game=match.getGame(playerId);delete sessions[playerId];cancelClock({id:playerId});if (!game) { return; }
      if (game.phase==='active') { match.resign(playerId,'Eine Person hat die Partie verlassen.');advance(game); }match.release(playerId);
    },
    activeGameCount:match.activeGameCount,drain:function () { draining=true; },
    notifyShutdown:function () { HOG.core.notifyGameShutdown(sessions,match.getGame,function (game) { publish(game,'Die Hall of Games startet gleich neu; diese Partie kann nicht erhalten bleiben.'); }); }
  };
};
