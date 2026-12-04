['DominoTiles','DominoRules','DominoSnapshot','DominoMatch','DominoComputer'].forEach(function (name) { require('server/games/domino/domain/'+name+'.js'); });
['DominoGuide','DominoOverlay','DominoEvents','DominoLobby'].forEach(function (name) { require('server/games/domino/ui/'+name+'.js'); });
HOG.games.domino={create:function (shared) {
  var tiles=HOG.game.DominoTiles,rules=HOG.game.createDominoRules(tiles),match=HOG.game.createDominoMatch(tiles,rules,HOG.core.random,HOG.game.createDominoSnapshot(rules));
  var overlay=HOG.ui.createDominoOverlay(shared.settings),lobby;
  var events=HOG.ui.createDominoEvents(match,HOG.game.createDominoComputer(tiles,rules,HOG.core.aiLevels,HOG.core.random),{
    openGame:overlay.openGame,openForUser:overlay.openForUser,
    onFinished:function (game) { lobby.releasePlayers([game.players[0].id]);if (shared.results && game.reason!=='resigned') { shared.results.announce({id:'domino',title:'Domino'},game); } },
    reopenLobby:function (user) { overlay.close(user);lobby.open(user); }});
  lobby=HOG.ui.createDominoLobby(shared.lobbyFactory,events);
  return {id:'domino',catalog:{id:'domino',title:'Domino',subtitle:'Gegen ein bis drei Computer',description:'Lege passende Steine an und leere deine Hand vor den anderen.',icon:'domino',image:'assets/game-art/domino.png'},
    eventPrefixes:['hog:lobby:domino:','hog:domino:'],open:lobby.open,lobby:lobby,
    onEventReceived:function (user,type,data,session) { return type.indexOf('hog:lobby:domino:')===0?lobby.onEventReceived(user,type,data,session):events.onEventReceived(user,type,data,session); },
    onUserLeft:function (user) { events.onUserLeft(user);lobby.onUserLeft(user); },activeGameCount:events.activeGameCount,
    drain:function () { events.drain();lobby.drain(); },notifyShutdown:function () { lobby.notifyShutdown();events.notifyShutdown(); }};
}};
