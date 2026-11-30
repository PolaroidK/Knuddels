const test=require('node:test'),assert=require('node:assert/strict');
const {setup,plain}=require('./rennen-fixture');
const {installViews}=require('../../support/backend-views');
for(const count of [2,3,4])test('lange gültige Rennen bleiben für alle Empfänger versendbar und enden regulär: '+count,()=>{
  const {context,match,rules,players}=setup(count),game=match.start(players).game,sessions={},messages=[];
  const fixture=installViews(context);context.HOG.core.viewSessions.registerGame('knuddelrennen','hog:rennen:state');
  const users=game.players.map(player=>{const user={getUserId:()=>player.id,sendAppContent:()=>({sendEvent(type,data){messages.push(plain(data));}})};fixture.attach(user);sessions[player.id]=context.HOG.core.viewSessions.open(user,{owner:'game:knuddelrennen',matchId:game.id,mode:context.AppViewMode.Popup,create:()=>context.AppContent.popupContent({},1000,820)});return user;});
  let largest=0;
  function publish(){assert.equal(context.HOG.core.publishSessionState(game.players,[sessions],'hog:rennen:state',player=>match.snapshot(game,player.id)),0);for(const viewer of game.players){const packet=match.snapshot(game,viewer.id);largest=Math.max(largest,JSON.stringify(packet).length);assert.ok(JSON.stringify(packet).length<=9000);assert.ok(packet.events.length<=12);assert.equal(packet.self,viewer.id);assert.deepEqual(plain(packet.players.map(p=>[p.id,p.lane,p.position,p.active])),plain(game.players.map(p=>[p.id,p.lane,p.position,p.active])));assert.equal(packet.eventFloor,packet.events[0].seq);}}
  [7,6,8,5].slice(0,count).forEach((lane,i)=>{assert.equal(match.chooseLane(game.players[i].id,lane).error,undefined);publish();});
  for(let roll=0;roll<600;roll++){assert.equal(match.roll(game.players[game.turnIndex].id,[6,6]).error,undefined);publish();if(roll%31===0)users.forEach(user=>assert.equal(context.HOG.core.stateSync.recover(user,{type:'hog:rennen:state',force:true},sessions[user.getUserId()]),true));}
  assert.equal(game.phase,'roll');assert.ok(game.players.every(p=>p.position===0));
  let turns=0;while(game.phase!=='finished'&&turns<60){const player=game.players[game.turnIndex],sum=player.lane;const pair=sum<=7?[1,sum-1]:[6,sum-6];assert.equal(match.roll(player.id,pair).error,undefined);turns++;publish();}
  assert.equal(game.phase,'finished');const winner=game.players.find(p=>p.id===game.winner);assert.equal(winner.position,rules.length(winner.lane));
  for(const user of users){const packet=match.snapshot(game,user.getUserId());assert.equal(packet.events.at(-1).winner,game.winner===user.getUserId()?'you':'opponent');assert.equal(context.HOG.core.stateSync.recover(user,{type:'hog:rennen:state',force:true},sessions[user.getUserId()]),true);}
  messages.forEach(packet=>assert.ok(JSON.stringify(packet).length<=9500));console.log('Rennen '+count+': 600 Fehlwürfe und regulärer Abschluss nach '+turns+' Trefferwürfen; höchstens '+largest+' Zeichen.');
});
test('frühe Bahnen sind nach vielen Meldungen vollständig und der letzte Wurf bleibt sichtbar',()=>{const {match,players}=setup(4),game=match.start(players).game;[7,6,8,5].forEach((lane,i)=>match.chooseLane(players[i].id,lane));for(let i=0;i<50;i++)match.roll(game.players[game.turnIndex].id,[6,6]);const state=match.snapshot(game,players[0].id);assert.ok(state.eventFloor>1);assert.equal(state.lastRoll.total,12);assert.equal(state.lastRoll.hit,false);assert.deepEqual(plain(state.players.map(p=>p.lane)),[7,6,8,5]);});
test('Aufgabe hält die eigene Ergebnisansicht offen und die anderen können weiterspielen',()=>{
  const {context,match,rules,players}=setup(3),closed=[],lobbies=[],sent=[];let activeGame;
  context.HOG.core.openGameTables=()=>{};context.HOG.core.publishSessionState=(entries,maps,type,project)=>entries.forEach(entry=>{const packet=project(entry);sent.push({id:entry.id,packet:plain(packet)});});
  const events=context.HOG.ui.createKnuddelrennenEvents(match,rules,{closeGame:user=>closed.push(user.getUserId()),reopenLobby:user=>lobbies.push(user.getUserId())});
  events.startFromLobby({players:players.map(player=>({...player,options:{colour:player.colour}})),settings:{timeout:false,level:'medium'}},players.map(()=>({sendEvent(){}})));
  activeGame=match.getGame(players[0].id);[7,6,8].forEach((lane,i)=>match.chooseLane(players[i].id,lane));const user={getUserId:()=>players[0].id};events.onEventReceived(user,'hog:rennen:resign',{},{});
  assert.equal(closed.length,0);assert.ok(sent.some(value=>value.id===players[0].id&&value.packet.resigned));assert.equal(activeGame.phase,'roll');
  events.onEventReceived(user,'hog:rennen:replay',{},{});assert.equal(lobbies.length,1);assert.equal(match.getGame(players[0].id),null);assert.equal(match.getGame(players[1].id),activeGame);
  assert.equal(match.roll(players[1].id,[6,6]).error,undefined);
});
test('Entfernen einer alten Partie löscht keine neue Partie einer ausgeschiedenen Person',()=>{const {match,players}=setup(3),old=match.start(players).game;match.resign(players[0].id);match.releasePlayer(players[0].id);const fresh=match.start([players[0],{id:'new-person',nick:'Neu',colour:'red'}]).game;assert.ok(fresh);match.remove(old);assert.equal(match.getGame(players[0].id),fresh);});
test('Wiederaufnahme ohne vorhandenes Rennen bleibt ohne Ausnahme',()=>{const {context,match,rules}=setup(),events=context.HOG.ui.createKnuddelrennenEvents(match,rules,{});assert.equal(events.restore({getUserId:()=>0}),null);});
test('eine Partie bleibt nach Ausscheiden und Freigabe ihrer ersten Person aktiv gezählt',()=>{
 const {match,players}=setup(3);match.start(players);match.resign(players[0].id);match.releasePlayer(players[0].id);assert.equal(match.activeGameCount(),1);
 assert.ok(match.start([players[0],{id:'new-person',nick:'Neu',colour:'red'}]).game);assert.equal(match.activeGameCount(),2);
});
test('alle menschlichen Ergebnisansichten kehren unabhängig zurück und die Auswertung bleibt geplant',()=>{
 const {context,match,rules,players,timers}=setup(2),lobbies=[],results=[];context.HOG.core.openGameTables=()=>{};context.HOG.core.publishSessionState=()=>0;
 const events=context.HOG.ui.createKnuddelrennenEvents(match,rules,{reopenLobby:user=>lobbies.push(user.getUserId()),onGameFinished:game=>results.push(game.id)});
 events.startFromLobby({players:players.map(player=>({...player,options:{colour:player.colour}})),settings:{timeout:false}},players.map(()=>({sendEvent(){}})));
 const game=match.getGame(players[0].id),users=players.map(player=>({getUserId:()=>player.id}));events.onEventReceived(users[0],'hog:rennen:resign',{},{});
 events.onEventReceived(users[0],'hog:rennen:replay',{},{});assert.equal(match.getGame(players[1].id),game);
 events.onEventReceived(users[1],'hog:rennen:replay',{},{});assert.deepEqual(lobbies,players.map(p=>p.id));
 timers.filter(timer=>!timer.cancelled).forEach(timer=>timer.work());assert.deepEqual(results,[game.id]);assert.equal(match.activeGameCount(),0);
});
for(const count of [2,3,4])test('gemischte lange Rennen mit tatsächlichen KI-Würfen bleiben bis zum regulären Ende spielbar: '+count,()=>{
 const {context,match,computer,players}=setup(count);let seed=4703;context.HOG.core.random=context.HOG.core.createRandom(()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;});players.forEach((p,i)=>{p.computer=i>0;p.level=['easy','medium','hard'][i%3];});const game=match.start(players).game;
 match.chooseLane(players[0].id,7);while(game.phase==='draft'){const active=game.players[game.turnIndex];assert.equal(computer.draft(match,game,active,active.level).error,undefined);}
 let turns=0;while(game.phase!=='finished'&&turns<2500){const active=game.players[game.turnIndex];assert.equal((active.computer?computer.roll(match,active):match.roll(active.id)).error,undefined);for(const player of game.players){const packet=match.snapshot(game,player.id);assert.ok(JSON.stringify(packet).length<=9000);assert.ok(packet.events.length<=12);}turns++;}
 assert.equal(game.phase,'finished');assert.ok(game.players.some(p=>p.id===game.winner));console.log('Gemischtes Rennen '+count+': reguläres Ende nach '+turns+' tatsächlichen Würfen.');
});
