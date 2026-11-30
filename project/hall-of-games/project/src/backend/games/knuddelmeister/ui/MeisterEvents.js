// Orchestriert Sitzungen, Wiederaufnahme, Zugzeit und den zentralen Computerzug-Treiber.
HOG.ui.createMeisterEvents = function (match, rules, computer, callbacks) {
  var sessions = {}, timers = {}, draining = false, TYPE = 'hog:meister:state', TURN_MS = 30000, driver;
  function id(user) { return String(user.getUserId()); }
  function publish(game, notice) { HOG.core.publishSessionState(game.players.filter(function (p) { return !p.computer && match.getGame(p.id)===game; }), [sessions], TYPE, function (p) { return match.snapshot(game,p.id,notice); }); }
  function cancel(game) { if (timers[game.id]) { clearTimeout(timers[game.id]); delete timers[game.id]; } driver.cancel(game); }
  function advance(game, notice) {
    cancel(game);
    if (game.phase === 'finished') {
      publish(game,notice);
      if (!game.reported) { game.reported=true; callbacks.onFinished(game); }
      return;
    }
    if (game.players[game.turnSeat].computer) { game.turnDeadline=null; publish(game,notice); driver.schedule(game); return; }
    game.turnDeadline=game.timeoutEnabled ? Date.now()+TURN_MS+650 : null; publish(game,notice);
    if (game.timeoutEnabled) { timers[game.id]=setTimeout(function () { var result=match.timeout(game); if (!result.error) { advance(game); } },TURN_MS+650); if (timers[game.id].unref) { timers[game.id].unref(); } }
  }
  driver=HOG.core.computerTurns.createDriver({
    isComputerTurn: function (game) { return game.phase==='active' && game.players[game.turnSeat].computer; },
    legalMoves: rules.actions, chooseMove: function (game) { return computer.choose(game,game.level); }, animationMs: 650,
    applyMove: function (game,action) { var result=match.move(game.turn,Object.assign({matchId:game.id,ply:game.ply},action)); if (!result.error) { advance(game); } }
  });
  function begin(players, settings, incoming) {
    var result;
    if (draining) { return {error:'Neue Partien sind während der Aktualisierung gesperrt.'}; }
    result=match.start(players,settings); if (result.error) { return result; }
    result.game.level=HOG.core.aiLevels.normalize(settings.level);
    result.game.players.forEach(function (p,index) { if (!p.computer) { sessions[p.id]=incoming[index]; } });
    HOG.core.openGameTables(result.game,sessions,callbacks.openGame,true); advance(result.game); return result;
  }
  function send(session,type,payload) { return HOG.core.sendSessionEvent(session,type,payload); }
  function restore(user) {
    var game=match.getGame(id(user)),session;
    if (!game) { return null; }
    session=callbacks.openForUser(user,{matchId:game.id,playerCount:2}); if (!session) { return null; }
    sessions[id(user)]=session; publish(game); return session;
  }
  return {
    startFromLobby: function (entry,incoming) { return begin(entry.players,entry.settings,incoming); },
    startComputer: function (user,settings,session) {
      var result=begin([{id:id(user),nick:user.getNick()},{id:'meister-bot-'+id(user),nick:HOG.core.computerNames.pick(settings.level),computer:true}],settings,[session]);
      if (result.error) { send(session,'hog:meister:error',{message:result.error}); } return result;
    },
    restore:restore, hasGame:function (user) { return !!match.getGame(id(user)); },
    onEventReceived: function (user,type,data,session) {
      var playerId=id(user),game=match.getGame(playerId),result;
      if (!game) { send(session,'hog:meister:error',{message:'Keine Partie verbunden. Öffne Knuddelmeister über den Katalog.'}); return; }
      if (HOG.core.viewSessions && !HOG.core.viewSessions.acceptsState(user,TYPE,session,game.id)) { return; }
      if (session) { sessions[playerId]=session; }
      if (type==='hog:meister:connect') { publish(game); return; }
      if (type==='hog:meister:replay') {
        if (game.phase!=='finished') { send(session,'hog:meister:error',{message:'Beende zuerst deine laufende Partie.'}); return; }
        // Die andere Person darf ihre eigene Ergebnisszene noch ansehen und wiederverbinden.
        delete sessions[playerId]; match.release(playerId); callbacks.reopenLobby(user); return;
      }
      if (type==='hog:meister:move') { result=match.move(playerId,data); }
      else if (type==='hog:meister:resign') { result=match.resign(playerId); } else { return; }
      if (result.error) { send(session,'hog:meister:error',{message:result.error}); publish(game); } else { advance(result.game); }
    },
    onUserLeft: function (user) { var game=match.getGame(id(user)),result; delete sessions[id(user)]; if (!game) { return; } if (game.phase==='active') { result=match.resign(id(user),'Die andere Person hat die Partie verlassen.'); if (!result.error) { advance(game); } } match.release(id(user)); },
    activeGameCount:match.activeGameCount, drain:function () { draining=true; },
    notifyShutdown:function () { HOG.core.notifyGameShutdown(sessions,match.getGame,function (game) { publish(game,'Die Hall of Games startet gleich neu; diese Partie kann nicht erhalten bleiben.'); }); }
  };
};
