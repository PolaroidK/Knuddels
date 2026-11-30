const test = require('node:test'), assert = require('node:assert/strict');
const { setup } = require('./leiter-fixture');

test('hält den ausgeschiedenen Platz bis zur eigenen Lobbyaktion und veröffentlicht weitere Züge', () => {
  const f = setup(4), packets = [], session = { sendEvent(type, data) { packets.push({ type, data }); } }, user = { getUserId: () => f.players[0].id };
  const events = f.context.HOG.ui.createKnuddelleiterEvents(f.match, { openGame: () => session, reopenLobby() {} });
  const game = events.startFromLobby({ players: f.players.map(p => ({ ...p, options: { colour: p.colour } })), settings: { timeout: false } }, [session, session, session, session]).game;
  events.onEventReceived(user, 'hog:leiter:resign', {}, session); assert.equal(f.match.getGame(f.players[0].id), game);
  assert.ok(packets.some(packet => packet.data.resigned));
  events.onEventReceived(user, 'hog:leiter:replay', {}, session); assert.equal(f.match.getGame(f.players[0].id), null);
  assert.equal(f.match.getGame(f.players[1].id), game); assert.equal(f.match.activeGameCount(), 1);
});

test('gibt nur den eigenen Platz frei und schützt neue Partien vor alter Bereinigung und Versand', () => {
  const f=setup(4),packets=[],sessions=f.players.map(player=>({sendEvent(type,data){packets.push({player:player.id,type,data});}}));
  const user=player=>({getUserId:()=>player.id,getNick:()=>player.nick});
  const events=f.context.HOG.ui.createKnuddelleiterEvents(f.match,{openGame:session=>session,reopenLobby(){}});
  const open=(people,list)=>events.startFromLobby({players:people.map(player=>({...player,options:{colour:player.colour}})),settings:{timeout:false}},list).game;
  const old=open(f.players,sessions);events.onEventReceived(user(f.players[0]),'hog:leiter:resign',{},sessions[0]);events.onEventReceived(user(f.players[0]),'hog:leiter:replay',{},sessions[0]);
  const replacement=open([f.players[0],{id:'neu',nick:'Neu',colour:'pink'}],[sessions[0],{sendEvent(){}}]);
  events.onEventReceived(user(f.players[1]),'hog:leiter:roll',{},sessions[1]);
  assert.equal(packets.filter(packet=>packet.player===f.players[0].id).at(-1).data.id,replacement.id);
  f.context.HOG.core.stateSync.recover(user(f.players[0]),{type:'hog:leiter:state',force:true},sessions[0]);assert.equal(packets.at(-1).data.id,replacement.id);
  assert.equal(f.match.activeGameCount(),2);f.match.remove(old);assert.equal(f.match.getGame(f.players[0].id),replacement);assert.equal(f.match.activeGameCount(),1);
});

test('wertet beendet genau einmal aus und löst keine bereits neu belegte Lobbyrolle', () => {
  const f=setup(),session={sendEvent(){}},user={getUserId:()=>f.players[0].id};let released,announced=0;
  const events=f.context.HOG.ui.createKnuddelleiterEvents(f.match,{openGame:()=>session,reopenLobby(){},onGameFinished(){announced++;},onFinished(game,ids){released=ids;}});
  const game=events.startFromLobby({players:f.players.map(player=>({...player,options:{colour:player.colour}})),settings:{timeout:false}},[session,session]).game;
  events.onEventReceived(user,'hog:leiter:resign',{},session);const pending=f.timers.at(-1);events.onEventReceived(user,'hog:leiter:replay',{},session);
  const replacement=f.match.start([f.players[0],{id:'neu',nick:'Neu',colour:'pink'}]).game;pending.work();pending.work();
  assert.equal(announced,1);assert.deepEqual(Array.from(released),[f.players[1].id]);assert.equal(f.match.getGame(f.players[0].id),replacement);assert.equal(f.match.getGame(f.players[1].id),game);
});

test('würfelt nach Timeout genau einmal und ignoriert einen bereits überholten Zugtermin', () => {
  const f=setup(),session={sendEvent(){}},user={getUserId:()=>f.players[0].id};
  const events=f.context.HOG.ui.createKnuddelleiterEvents(f.match,{openGame:()=>session});
  const game=events.startFromLobby({players:f.players.map(player=>({...player,options:{colour:player.colour}})),settings:{timeout:true}},[session,session]).game;
  const expired=f.timers.at(-1);assert.equal(expired.delay,30000);expired.work();assert.ok(game.events.some(event=>event.type==='roll'&&event.automatic));
  const after=game.eventSeq;expired.work();assert.equal(game.eventSeq,after);
  const pending=f.timers.at(-1);f.match.roll(game.players[game.turnIndex].id,1);const changed=game.eventSeq;pending.work();assert.equal(game.eventSeq,changed);
});
