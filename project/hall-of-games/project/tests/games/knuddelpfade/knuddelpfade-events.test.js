const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../../src/backend');
test('persönliche Lobbyrückkehr beendet die übrige Partie nicht und sendet deren Stand nicht in eine neue Partie',()=>{
  const sent=[],opened=[],context={HOG:{game:{},ui:{},core:{publishSessionState(players,sessions,type,project){players.forEach(p=>sessions[0][p.id]?.sendEvent(type,project(p)));},openGameTables(){},computerTurns:{thinkDelay:()=>500}}},setTimeout:()=>1,clearTimeout(){}};
  for(const file of ['core/HogPlayerColours','games/knuddelpfade/domain/KnuddelpfadeTiles','games/knuddelpfade/domain/KnuddelpfadeMatch','games/knuddelpfade/ui/HogKnuddelpfadeEvents'])vm.runInNewContext(fs.readFileSync(path.join(root,file+'.js'),'utf8'),context);
  const match=context.HOG.game.createKnuddelpfadeMatch(context.HOG.game.createKnuddelpfadeTiles()),events=context.HOG.ui.createKnuddelpfadeEvents(match,{}, {reopenLobby:u=>opened.push(u.getUserId())});
  const user={getUserId:()=>1},session={sendEvent:(type,state)=>sent.push({type,state})};
  const old=events.startFromLobby({players:[1,2,3,4].map(id=>({id,nick:'Person '+id,options:{}}))},[session]).game;
  events.onEventReceived(user,'hog:paths:replay',{},session); assert.equal(opened.length,0);
  events.onEventReceived(user,'hog:paths:resign',{},session); assert.equal(old.phase,'active');
  events.onEventReceived(user,'hog:paths:replay',{},session); assert.deepEqual(opened,[1]); assert.equal(match.getGame(1),null); assert.equal(match.getGame(2),old);
  const next=match.start([{id:1,nick:'Person 1'},{id:5,nick:'Person 5'}]).game;
  events.onEventReceived(user,'hog:paths:connect',{},session); sent.length=0;
  events.onEventReceived({getUserId:()=>2},'hog:paths:resign',{}); assert.equal(sent.length,0);
  assert.equal(match.getGame(1),next); assert.equal(events.activeGameCount(),2);
});
