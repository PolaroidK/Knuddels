const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../../src/backend');
function fixture(){
  let now=1000,poll;const delivered=[];
  const context={HOG:{core:{publishSessionState(players,stores,type,project){players.forEach(p=>stores[0][p.id]?.sendEvent(type,project(p)));},openGameTables(){}},game:{},ui:{}},Date:class extends Date{static now(){return now;}},setTimeout:()=>1,clearTimeout(){},setInterval(fn){poll=fn;}};
  for(const file of ['core/HogAiLevels',...['ChessBoard','ChessMoves','ChessExecution','ChessStatus','ChessNotation'].map(n=>'games/schach/shared/'+n),...['ChessClock','ChessMatch'].map(n=>'games/schach/domain/'+n),'games/schach/ui/HogSchachEvents'])vm.runInNewContext(fs.readFileSync(path.join(root,file+'.js'),'utf8'),context);
  const match=context.HOG.game.createChessMatch(context.HOG.game.createChessClock()),events=context.HOG.ui.createSchachEvents(match,{},{}),people=[{id:'1',nick:'Anna'},{id:'2',nick:'Ben'}];
  const sessions=people.map(p=>({sendEvent:(type,state)=>delivered.push({id:p.id,type,state})}));
  const game=events.startFromLobby({players:people,settings:{options:{timeMode:'10+0'}}},sessions).game;
  const user=n=>({getUserId:()=>n,getNick:()=>people[n-1].nick});
  return {game,events,user,delivered,advance(ms){now+=ms;poll();},connect(n){events.onEventReceived(user(n),'hog:chess:connect',{},sessions[n-1]);}};
}
test('menschliche Denkpause bleibt trotz 60 Sekunden ohne Spielaktion verbunden',()=>{
  const f=fixture();f.connect(1);f.connect(2);f.advance(65000);assert.equal(f.game.phase,'active');assert.equal(f.game.state.history.length,0);
});
test('echte Trennung beendet erst nach der Wiederverbindungsfrist; Rückkehr hebt sie auf',()=>{
  const f=fixture();f.connect(1);f.connect(2);f.events.onUserLeft(f.user(1));f.advance(59000);assert.equal(f.game.phase,'active');
  f.connect(1);f.advance(65000);assert.equal(f.game.phase,'active');
  f.events.onUserLeft(f.user(1));f.advance(61000);assert.equal(f.game.phase,'finished');assert.equal(f.game.status.result,'0-1');
});
