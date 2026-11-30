const test=require('node:test'),assert=require('node:assert/strict');
const {setup,request}=require('./meister-fixture');
function eventsFixture(timeout=false,human=false) {
  const f=setup(),sent=[],peerSent=[],timers=[],finished=[],opened=[];f.match.remove(f.game);
  f.context.setTimeout=(work,ms)=>{const timer={work,ms,cancelled:false,unref(){}};timers.push(timer);return timer;};
  f.context.clearTimeout=timer=>{timer.cancelled=true;};
  ['HogComputerTurns','HogSessionPublisher','HogComputerNames'].forEach(name=>f.load('core/'+name+'.js'));
  f.load('games/knuddelmeister/ui/MeisterEvents.js');
  const user={getUserId:()=>7,getNick:()=> 'Mensch'},session={getUser:()=>user,sendEvent:(type,data)=>sent.push({type,data})};
  const peer={getUserId:()=>8,getNick:()=> 'Andere Person'},peerSession={getUser:()=>peer,sendEvent:(type,data)=>peerSent.push({type,data})};
  const callbacks={openGame:s=>s,openForUser:user=>{opened.push(true);return user.getUserId()===8?peerSession:session;},onFinished:game=>finished.push(game),reopenLobby:()=>opened.push('lobby')};
  const events=f.context.HOG.ui.createMeisterEvents(f.match,f.rules,f.computer,callbacks);
  if(human)events.startFromLobby({players:[{id:'7',nick:'Mensch'},{id:'8',nick:'Andere Person'}],settings:{timeout}},[session,peerSession]);else events.startComputer(user,{level:'hard',timeout},session);
  return {...f,events,user,peer,session,peerSession,sent,peerSent,timers,finished,opened,game:f.match.getGame('7')};
}
test('verbindet Computerpartie, echte Antwort und Wiederaufnahme ohne doppelte Züge',()=>{
  const f=eventsFixture(),{game,events,user,session}=f;assert.equal(f.sent.at(-1).type,'hog:meister:state');
  events.onEventReceived(user,'hog:meister:move',request(game,f.rules.actions(game)[0]),session);
  assert.equal(game.ply,1);const timer=f.timers.find(t=>!t.cancelled);assert.ok(timer.ms>=1600);timer.work();assert.equal(game.ply,2);
  const before=game.eventSeq;events.restore(user);assert.equal(f.opened.length,1);assert.equal(game.eventSeq,before);assert.equal(f.sent.at(-1).data.ply,2);
});
test('meldet Aufgabe genau einmal, sperrt verspätete KI und gibt die Lobby wieder frei',()=>{
  const f=eventsFixture();f.events.onEventReceived(f.user,'hog:meister:move',request(f.game,f.rules.actions(f.game)[0]),f.session);
  const timer=f.timers.find(t=>!t.cancelled);f.events.onEventReceived(f.user,'hog:meister:resign',{},f.session);
  assert.equal(f.finished.length,1);assert.equal(f.game.phase,'finished');timer.work();assert.equal(f.game.ply,1);
  f.events.onEventReceived(f.user,'hog:meister:resign',{},f.session);assert.equal(f.finished.length,1);
  f.events.onEventReceived(f.user,'hog:meister:replay',{},f.session);assert.equal(f.match.getGame('7'),null);assert.equal(f.match.getGame('meister-bot-7'),null);assert.ok(f.opened.includes('lobby'));
});
test('verhindert aktiven Lobbywechsel und beendet die Partie bei Verlassen',()=>{
  const f=eventsFixture();f.events.onEventReceived(f.user,'hog:meister:replay',{},f.session);assert.ok(!f.opened.includes('lobby'));assert.equal(f.game.phase,'active');
  f.events.onUserLeft(f.user);assert.equal(f.finished.length,1);assert.equal(f.game.phase,'finished');assert.equal(f.match.activeGameCount(),0);assert.equal(f.match.getGame('7'),null);
});
test('Zugzeit beendet nur aktive Partien und Drain verhindert ausschließlich neue Starts',()=>{
  const f=eventsFixture(true),timer=f.timers.find(t=>!t.cancelled);assert.ok(f.game.turnDeadline>Date.now());assert.ok(timer.ms>=30000);
  timer.work();assert.equal(f.game.phase,'finished');assert.match(f.game.reason,/Zugzeit/);
  f.events.drain();const next={getUserId:()=>99,getNick:()=> 'Neu'};assert.ok(f.events.startComputer(next,{level:'easy'},f.session).error);assert.equal(f.match.getGame('99'),null);
});
test('Wiederaufnahme eines alten Ergebnisses überschreibt keine neue Partie der anderen Person',()=>{
  const f=eventsFixture(false,true),old=f.game;f.events.onEventReceived(f.user,'hog:meister:resign',{},f.session);
  f.events.onEventReceived(f.user,'hog:meister:replay',{},f.session);f.events.startComputer(f.user,{level:'easy',timeout:false},f.session);
  const current=f.match.getGame('7'),sent=f.sent.length;assert.notEqual(current,old);f.events.restore(f.peer);
  assert.equal(f.sent.length,sent);assert.equal(f.peerSent.at(-1).data.id,old.id);assert.equal(f.match.getGame('7'),current);
});
