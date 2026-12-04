// Komposition des eigenen Pakets; gemeinsame Infrastruktur bleibt im HOG-Core.
['NetzTiles','NetzGeometry','NetzPlacement','NetzNetworks','NetzLongestRoute','NetzScoring','NetzRules','NetzSnapshot','NetzMatch','NetzComputer'].forEach(function (name) { require('server/games/knuddelnetz/domain/'+name+'.js'); });
['NetzGuide','NetzOverlay','NetzEvents','NetzLobby'].forEach(function (name) { require('server/games/knuddelnetz/ui/'+name+'.js'); });
HOG.games.knuddelnetz={create:function (shared) {
  var tiles=HOG.game.NetzTiles,geometry=HOG.game.NetzGeometry,placement=HOG.game.createNetzPlacement(tiles,geometry);
  var scoring=HOG.game.createNetzScoring(HOG.game.createNetzNetworks(tiles,geometry),HOG.game.createNetzLongestRoute(tiles,geometry));
  var rules=HOG.game.createNetzRules(tiles,placement),snapshot=HOG.game.createNetzSnapshot(scoring,rules);
  var match=HOG.game.createNetzMatch(rules,scoring,function () { return HOG.core.dice.many(4,HOG.core.random.next); },snapshot),overlay=HOG.ui.createNetzOverlay(shared.settings),lobby;
  var events=HOG.ui.createNetzEvents(match,HOG.game.createNetzComputer(rules,scoring,geometry,HOG.core.aiLevels,HOG.core.random),{
    openGame:overlay.openGame,openForUser:overlay.openForUser,
    onFinished:function (game) {
      if (game.players.length===2 && !game.players.some(function (p) { return p.computer; })) { HOG.core.finishLobbyGame(lobby,game); }
      else { lobby.releasePlayers(game.players.map(function (p) { return p.id; })); }
      if (shared.results && game.players.length===2) { shared.results.announce({id:'knuddelnetz',title:'Knuddelnetz'},game); }
    },reopenLobby:function (user) { overlay.close(user);lobby.open(user); }});
  lobby=HOG.ui.createNetzLobby(shared.lobbyFactory,events);
  return {id:'knuddelnetz',catalog:{id:'knuddelnetz',title:'Knuddelnetz',subtitle:'Solo, Duell oder Computer',description:'Plane Straßen und Schienen, verbinde Ausgänge und baue das wertvollste Netz.',icon:'knuddelnetz',image:'assets/game-art/knuddelnetz.png'},
    eventPrefixes:['hog:lobby:knuddelnetz:','hog:netz:'],open:lobby.open,lobby:lobby,
    onEventReceived:function (user,type,data,session) { return type.indexOf('hog:lobby:knuddelnetz:')===0?lobby.onEventReceived(user,type,data,session):events.onEventReceived(user,type,data,session); },
    onUserLeft:function (user) { events.onUserLeft(user);lobby.onUserLeft(user); },activeGameCount:events.activeGameCount,
    drain:function () { events.drain();lobby.drain(); },notifyShutdown:function () { lobby.notifyShutdown();events.notifyShutdown(); }};
}};
