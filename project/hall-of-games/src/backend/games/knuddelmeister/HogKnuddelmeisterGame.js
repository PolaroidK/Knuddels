// Komposition des Knuddelmeister-Pakets; Regeln, KI, Transport und Oberflächen bleiben getrennt.
['MeisterCards','MeisterRules','MeisterSnapshot','MeisterMatch','MeisterComputer'].forEach(function (name) { require('server/games/knuddelmeister/domain/'+name+'.js'); });
['MeisterGuide','MeisterOverlay','MeisterEvents','MeisterLobby'].forEach(function (name) { require('server/games/knuddelmeister/ui/'+name+'.js'); });
HOG.games.knuddelmeister={create:function (shared) {
  var rules=HOG.game.createMeisterRules(HOG.game.MeisterCards),match=HOG.game.createMeisterMatch(rules,HOG.game.createMeisterSnapshot(rules),HOG.core.random.shuffle),lobby;
  var overlay=HOG.ui.createMeisterOverlay(shared.settings);
  var events=HOG.ui.createMeisterEvents(match,rules,HOG.game.createMeisterComputer(rules,HOG.core.aiLevels,HOG.core.random),{
    openGame:overlay.openGame,openForUser:overlay.openForUser,
    onFinished:function (game) {
      if (game.players.some(function (player) { return player.computer; })) { lobby.releasePlayers(game.players.map(function (player) { return player.id; })); }
      else { HOG.core.finishLobbyGame(lobby,game); }
      if (shared.results) { shared.results.announce({id:'knuddelmeister',title:'Knuddelmeister'},game); }
    },
    reopenLobby:function (user) { overlay.close(user); lobby.open(user); }
  });
  lobby=HOG.ui.createMeisterLobby(shared.lobbyFactory,events);
  return {id:'knuddelmeister',catalog:{id:'knuddelmeister',title:'Knuddelmeister',subtitle:'1 gegen 1 oder Computer',description:'Lass Bewegungskarten kreisen und erobere den gegnerischen Tempel.',icon:'knuddelmeister',image:'assets/game-art/knuddelmeister.png'},
    eventPrefixes:['hog:lobby:knuddelmeister:','hog:meister:'],open:lobby.open,lobby:lobby,
    onEventReceived:function (user,type,data,session) { return type.indexOf('hog:lobby:knuddelmeister:')===0 ? lobby.onEventReceived(user,type,data,session) : events.onEventReceived(user,type,data,session); },
    onUserLeft:function (user) { events.onUserLeft(user); lobby.onUserLeft(user); },activeGameCount:events.activeGameCount,
    drain:function () { events.drain(); lobby.drain(); },notifyShutdown:function () { lobby.notifyShutdown(); events.notifyShutdown(); }};
}};
