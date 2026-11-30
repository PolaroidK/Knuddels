const test=require('node:test'),assert=require('node:assert/strict');
const {setup,request}=require('./domino-fixture');
function fixture(count=1,strength='hard') {
 const f=setup(),timers=[],sent=[],finished=[],opened=[];f.match.resign('human',request(f.game));f.match.release('human');
 f.context.setTimeout=(work,ms)=>{const timer={work,ms,cancelled:false,unref(){}};timers.push(timer);return timer;};f.context.clearTimeout=t=>{t.cancelled=true;};
 for(const name of ['HogComputerTurns','HogSessionPublisher','HogComputerNames'])f.load('core/'+name+'.js');f.load('games/domino/ui/DominoEvents.js');
 const user={getUserId:()=>7,getNick:()=> 'Mensch'},session={getUser:()=>user,sendEvent:(type,data)=>sent.push({type,data})};
 const events=f.context.HOG.ui.createDominoEvents(f.match,f.computer,{openGame:s=>s,openForUser:()=>{opened.push('table');return session;},onFinished:g=>finished.push(g),reopenLobby:()=>opened.push('lobby')});
 events.startComputer(user,{opponents:String(count),strength,colour:'green'},session);
 const game=f.match.getGame('7');
 const cpu=()=>{const timer=timers.find(t=>!t.cancelled);assert.ok(timer);assert.ok(timer.ms>=1600);timer.work();};
 const human=()=>{for(let n=0;game.current!==0&&game.phase==='active'&&n<20;n++)cpu();assert.equal(game.current,0);};
 return {...f,game,events,timers,sent,finished,opened,user,session,cpu,human};
}
test('richtet ein bis drei Computer mit sichtbarer Denkphase und gewählter Stufe ein',()=>{
 for(const count of [1,2,3]){const f=fixture(count);assert.equal(f.game.players.length,count+1);assert.equal(f.game.level,'hard');assert.ok(f.game.players.slice(1).every(p=>p.level==='hard'&&p.nick!=='Computer'));f.human();assert.equal(f.sent.at(-1).type,'hog:domino:state');assert.ok(JSON.stringify(f.sent.at(-1).data).length<9000);}
});
test('sperrt veraltete Revisionen, fremde Sitzungen und vorzeitige Lobby-Rückkehr',()=>{
 const f=fixture();f.human();const move=f.rules.options(f.game,0).moves[0],action=request(f.game,{type:'place',...move});
 f.events.onEventReceived(f.user,'hog:domino:place',action,f.session);const length=f.game.chain.length;
 f.events.onEventReceived(f.user,'hog:domino:place',action,f.session);assert.equal(f.game.chain.length,length);assert.ok(f.sent.some(e=>e.type==='hog:domino:error'));
 f.context.HOG.core.viewSessions={acceptsState:()=>false};f.events.onEventReceived(f.user,'hog:domino:resign',request(f.game),f.session);assert.equal(f.game.phase,'active');
 f.context.HOG.core.viewSessions.acceptsState=()=>true;f.events.onEventReceived(f.user,'hog:domino:replay',{},f.session);assert.ok(!f.opened.includes('lobby'));
});
test('markiert Wiederöffnungen bis zur nächsten eigenen Aktion als wiederhergestellt',()=>{
 const f=fixture();f.human();f.events.restore(f.user);assert.equal(f.sent.at(-1).data.restored,true);
 f.events.onEventReceived(f.user,'hog:domino:connect',{},f.session);assert.equal(f.sent.at(-1).data.restored,true);
 const options=f.rules.options(f.game,0),move=options.moves[0],type=move?'place':options.canDraw?'draw':'pass';
 f.events.onEventReceived(f.user,'hog:domino:'+type,request(f.game,move),f.session);assert.equal(f.sent.at(-1).data.restored,false);
});
test('meldet Aufgabe einmal, stoppt verspätete Computer und räumt beim Verlassen auf',()=>{
 const f=fixture(3);f.human();const before=f.game.eventSeq;
 f.events.onEventReceived(f.user,'hog:domino:resign',request(f.game),f.session);assert.equal(f.game.reason,'resigned');assert.equal(f.finished.length,1);
 for(const timer of f.timers)timer.work();assert.equal(f.game.eventSeq,before+1);assert.equal(f.finished.length,1);
 f.events.onEventReceived(f.user,'hog:domino:resign',request(f.game),f.session);assert.equal(f.finished.length,1);
 f.events.onEventReceived(f.user,'hog:domino:replay',{},f.session);assert.equal(f.match.getGame('7'),null);assert.ok(f.opened.includes('lobby'));
 const g=fixture();g.events.onUserLeft(g.user);assert.equal(g.match.getGame('7'),null);for(const timer of g.timers)timer.work();assert.equal(g.game.phase,'finished');
});
test('weist ungültige Gegnerzahlen ab und lässt beim Drain bestehende Partien auslaufen',()=>{
 const f=fixture();f.events.drain();f.events.startComputer({getUserId:()=>9,getNick:()=> 'Neu'},{opponents:1},f.session);assert.equal(f.match.getGame('9'),null);assert.match(f.sent.at(-1).data.message,/Aktualisierung/);
 const g=fixture(8);assert.equal(g.game,null);assert.match(g.sent.at(-1).data.message,/drei/);
});
