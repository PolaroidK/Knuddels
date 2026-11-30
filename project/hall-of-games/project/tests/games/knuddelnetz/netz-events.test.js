const test=require('node:test'),assert=require('node:assert/strict');
const {setup,request}=require('./netz-fixture');
function fixture({solo=false,human=false,timeout=false}={}) {
  const f=setup(),timers=[],sent=[],peerSent=[],finished=[],opened=[];f.match.resign('a');f.match.release('a');f.match.release('b');
  f.context.setTimeout=(work,ms)=>{const timer={work,ms,cancelled:false,unref(){}};timers.push(timer);return timer;};f.context.clearTimeout=t=>{t.cancelled=true;};
  ['HogComputerTurns','HogSessionPublisher','HogComputerNames'].forEach(name=>f.load('core/'+name+'.js'));f.load('games/knuddelnetz/ui/NetzEvents.js');
  const user={getUserId:()=>7,getNick:()=> 'Mensch'},peer={getUserId:()=>8,getNick:()=> 'Andere Person'},session={getUser:()=>user,sendEvent:(type,data)=>sent.push({type,data})},peerSession={getUser:()=>peer,sendEvent:(type,data)=>peerSent.push({type,data})};
  const events=f.context.HOG.ui.createNetzEvents(f.match,f.computer,{openGame:s=>s,openForUser:u=>{opened.push(true);return u===peer?peerSession:session;},onFinished:g=>finished.push(g),reopenLobby:()=>opened.push('lobby')});
  if(human)events.startFromLobby({players:[{id:'7',nick:'Mensch'},{id:'8',nick:'Andere Person'}],settings:{timeout}},[session,peerSession]);else events.startSingle(user,{timeout,level:'easy'},session,solo);
  return {...f,game:f.match.getGame('7'),events,timers,sent,peerSent,finished,opened,user,peer,session,peerSession};
}
test('sendet unabhängige Zustände und echte sichtbare Computeraktionen',()=>{
  const f=fixture(),p=f.game.players[0];assert.equal(f.sent.at(-1).type,'hog:netz:state');
  const timer=f.timers.find(t=>!t.cancelled);assert.ok(timer.ms>=1600);timer.work();assert.equal(f.game.players[1].board.filter(Boolean).length,1);
  f.events.onEventReceived(f.user,'hog:netz:place',request(f.game,p,f.rules.moves(p,f.game.dice,false)[0]),f.session);assert.equal(p.board.filter(Boolean).length,1);assert.ok(JSON.stringify(f.sent.at(-1).data).length<9000);
});
test('stellt ohne doppelte Platzierungen wieder her und weist alte oder fremde Sitzungen ab',()=>{
  const f=fixture({human:true}),p=f.game.players[0],action=request(f.game,p,f.rules.moves(p,f.game.dice,false)[0]);f.events.onEventReceived(f.user,'hog:netz:place',action,f.session);const revision=p.revision;
  f.events.restore(f.user);assert.equal(p.revision,revision);assert.ok(f.opened.length);
  f.events.onEventReceived(f.user,'hog:netz:place',action,f.session);assert.equal(p.revision,revision);assert.ok(f.sent.some(e=>e.type==='hog:netz:error'));
  f.context.HOG.core.viewSessions={acceptsState:()=>false};f.events.onEventReceived(f.user,'hog:netz:resign',{},f.session);assert.equal(f.game.phase,'active');
});
test('meldet Aufgabe genau einmal, sperrt verspätete Computeraktionen und bietet Lobby-Rückkehr',()=>{
  const f=fixture(),timer=f.timers.find(t=>!t.cancelled);f.events.onEventReceived(f.user,'hog:netz:resign',{},f.session);assert.equal(f.game.phase,'finished');assert.equal(f.finished.length,1);timer.work();assert.equal(f.game.players[1].board.filter(Boolean).length,0);
  f.events.onEventReceived(f.user,'hog:netz:resign',{},f.session);assert.equal(f.finished.length,1);f.events.onEventReceived(f.user,'hog:netz:replay',{},f.session);assert.equal(f.match.getGame('7'),null);assert.equal(f.match.getGame('netz-bot-7'),null);assert.ok(f.opened.includes('lobby'));
});
test('verhindert aktive Lobby-Rückkehr und erhält alte Ergebnisse der anderen Person',()=>{
  const f=fixture({human:true});f.events.onEventReceived(f.user,'hog:netz:replay',{},f.session);assert.equal(f.game.phase,'active');assert.ok(!f.opened.includes('lobby'));
  const old=f.game;f.events.onEventReceived(f.user,'hog:netz:resign',{},f.session);f.events.onEventReceived(f.user,'hog:netz:replay',{},f.session);f.events.startSingle(f.user,{timeout:false,level:'easy'},f.session,true);const fresh=f.match.getGame('7'),count=f.sent.length;assert.notEqual(fresh,old);f.events.restore(f.peer);assert.equal(f.sent.length,count);assert.equal(f.peerSent.at(-1).data.id,old.id);
});
test('beendet bei Timeout und Verlassen, hält fremde Entscheidungszeiten stabil und sperrt neue Starts beim Drain',()=>{
  const f=fixture({human:true,timeout:true}),p=f.game.players[0],other=f.game.players[1],deadline=other.deadline;
  f.events.onEventReceived(f.user,'hog:netz:place',request(f.game,p,f.rules.moves(p,f.game.dice,false)[0]),f.session);assert.equal(other.deadline,deadline);
  const timer=f.timers.find(t=>!t.cancelled);timer.work();assert.equal(f.game.phase,'finished');assert.match(f.game.reason,/Entscheidungszeit/);
  const g=fixture({human:true});g.events.onUserLeft(g.user);assert.equal(g.game.phase,'finished');assert.equal(g.game.winner,'8');assert.equal(g.match.getGame('7'),null);assert.equal(g.finished.length,1);
  g.events.drain();assert.ok(g.events.startSingle({getUserId:()=>99,getNick:()=> 'Neu'},{timeout:false},g.session,true).error);
});
module.exports={fixture};
