const test = require('node:test'), assert = require('node:assert/strict');
const { setup } = require('./leiter-fixture');

test('versendet vollständige legale Langpartien an die richtigen 2/3/4 Personen samt Wiederaufnahme unter den Budgets', () => {
  const report = [], visited = new Set();
  for (const count of [2,3,4]) for (const initialSeed of [7,73]) {
    const f = setup(count); let seed = initialSeed, actions = 0, rawMax = 0, wireMax = 0;
    const random = () => { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const match = f.context.HOG.game.createKnuddelleiterMatch(f.board,random);
    const sessions = f.players.map(player => ({ sendEvent(type,data) { wireMax = Math.max(wireMax,JSON.stringify(data).length); assert.ok(JSON.stringify(data).length < 9500); f.messages.push({recipient:player.id,type,data}); } }));
    const users = f.players.map(player => ({getUserId:()=>player.id,getNick:()=>player.nick}));
    const events = f.context.HOG.ui.createKnuddelleiterEvents(match,{openGame:session=>session,openGameForUser:user=>sessions[f.players.findIndex(player=>player.id===user.getUserId())]});
    const game = events.startFromLobby({players:f.players.map(player=>({...player,options:{colour:player.colour}})),settings:{timeout:false}},sessions).game;
    for(const player of f.players)assert.equal(f.messages.filter(message=>message.recipient===player.id).at(-1).data.self,player.id,'Erster Versand muss die zufällige Startreihenfolge von den persönlichen Sitzungen trennen.');
    users.forEach((user,index)=>assert.equal(f.context.HOG.core.stateSync.recover(user,{type:'hog:leiter:state',force:true},sessions[index]),true));
    while(game.phase!=='finished' && actions++ < 2000) {
      const current=game.players[game.turnIndex], index=f.players.findIndex(player=>player.id===current.id), before=game.eventSeq;
      events.onEventReceived(users[index],'hog:leiter:roll',{},sessions[index]); assert.ok(game.eventSeq>before);
      game.events.filter(event=>event.seq>before && ['ladder','chute'].includes(event.type)).forEach(event=>visited.add(event.from));
      for(let receiver=0;receiver<count;receiver++) {
        const view=match.snapshot(game,f.players[receiver].id), packet=f.messages.filter(message=>message.recipient===f.players[receiver].id).at(-1);
        assert.equal(packet.data.self,f.players[receiver].id,'Sitzung muss trotz zufälliger Startreihenfolge zur richtigen Person gehören.');
        assert.equal(packet.data.eventSeq,game.eventSeq); assert.ok(packet.data._hogSync.revision);
        assert.deepEqual(Array.from(packet.data.players,entry=>entry.position),Array.from(game.players,entry=>entry.position));
        assert.equal(view.winner,game.winner===f.players[receiver].id?'you':game.winner?'opponent':null);
        assert.ok(view.players.every(entry=>entry.position>=0&&entry.position<=100)); assert.ok(view.events.length<=12); assert.ok(view.diceHistory.length<=12);
        rawMax=Math.max(rawMax,JSON.stringify(view).length); assert.ok(JSON.stringify(view).length<9000);
      }
      if(actions%7===0) users.forEach(user=>assert.ok(events.restore(user)));
    }
    assert.equal(game.phase,'finished'); assert.equal(game.endReason,'goal'); assert.equal(events.activeGameCount(),0); assert.ok(game.diceHistory.length>12);
    report.push({count,initialSeed,actions,events:game.eventSeq,rawMax,wireMax});
  }
  assert.deepEqual([...visited].sort((a,b)=>a-b),[3,17,18,41,48,71,74,97]);
  console.log('Auftrag-11-Langpartien '+JSON.stringify(report));
});

test('führt gemischte Partien mit tatsächlichem Computerwurf und erhaltener Stufe bis zum regulären Ziel', () => {
  for(const count of [2,4]) {
    const f=setup(count); let seed=91;
    const match=f.context.HOG.game.createKnuddelleiterMatch(f.board,()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;});
    const game=match.start(f.players.map((player,index)=>({...player,computer:index>0,level:'schwer'}))).game, computer=f.context.HOG.game.createKnuddelleiterComputer(); let actions=0;
    while(game.phase!=='finished'&&actions++<2000){const player=game.players[game.turnIndex];assert.ok(!(player.computer?computer.roll(match,player):match.roll(player.id)).error);}
    assert.equal(game.phase,'finished');assert.equal(game.endReason,'goal');assert.ok(game.players.every(player=>player.level==='schwer'));
  }
});
