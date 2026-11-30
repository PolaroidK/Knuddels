const test=require('node:test'),assert=require('node:assert/strict');
const {setup,request}=require('./meister-fixture');
const plain=value=>JSON.parse(JSON.stringify(value));
test('stellt zwei Meister und acht Schüler auf und verteilt fünf unterschiedliche offene Karten',()=>{
  const {cards,game}=setup(); assert.equal(cards.list().length,16); assert.equal(new Set(cards.list().map(c=>c.id)).size,16);
  assert.equal(cards.list().filter(c=>c.start===0).length,8); assert.equal(game.board.length,25);
  assert.deepEqual(plain(game.board.slice(0,5)),[-1,-1,-2,-1,-1]); assert.deepEqual(plain(game.board.slice(20)),[1,1,2,1,1]);
  assert.equal(new Set([...game.hands.flat(),game.exchange]).size,5); assert.equal(game.turnSeat,cards.get(game.exchange).start);
});
test('wendet alle 16 Muster aus beiden Perspektiven ohne Achsenvertauschung an',()=>{
  const {cards,rules}=setup(); for(const card of cards.list()) for(const seat of [0,1]) {
    const board=Array(25).fill(0);board[12]=seat?-2:2;const position={board,turnSeat:seat,hands:[[card.id],[card.id]],exchange:'crane'};
    const sign=seat?-1:1,expected=plain(card.steps).map(([x,y])=>12+x*sign+y*sign*5).sort((a,b)=>a-b);
    assert.deepEqual(plain(rules.moves(position)).map(m=>m.to).sort((a,b)=>a-b),expected,card.id+' Seite '+seat);
  }
});
test('springt über Figuren, blockiert eigene Zielfelder und lässt Kanten nie umbrechen',()=>{
  const {rules}=setup(),board=Array(25).fill(0);board[22]=2;board[17]=1;
  const p={board,turnSeat:0,hands:[['tiger'],['crane']],exchange:'boar'};
  assert.ok(rules.moves(p).some(m=>m.from===22&&m.to===12)); board[12]=1;assert.ok(!rules.moves(p).some(m=>m.from===22&&m.to===12));
  for(const from of [0,4,20,24]) {board.fill(0);board[from]=2;p.hands[0]=['dragon','crab'];for(const m of rules.moves(p))assert.ok(Math.abs(m.to%5-from%5)<=2);}
});
test('tauscht nur die benutzte Karte und gibt die vorherige Wechselkarte in denselben Slot',()=>{
  const {game,rules,match}=setup(),move=rules.moves(game)[0],before=plain(game.hands),old=game.exchange,seat=game.turnSeat;
  assert.equal(match.move(game.turn,request(game,move)).error,undefined);const slot=before[seat].indexOf(move.card);
  assert.equal(game.hands[seat][slot],old);assert.equal(game.exchange,move.card);assert.equal(game.turnSeat,1-seat);assert.equal(game.ply,1);
  assert.equal(game.hands[seat][1-slot],before[seat][1-slot]);assert.deepEqual(plain(game.hands[1-seat]),before[1-seat]);
});
for(const seat of [0,1])test('gewinnt durch Meisterschlag und Tempeleinzug auf Seite '+seat,()=>{
  for(const capture of [true,false]) {
    const {game,match}=setup();game.board.fill(0);game.turnSeat=seat;game.turn=game.players[seat].id;game.hands[seat]=['tiger','crab'];
    const from=seat?12:12,to=seat?22:2;game.board[from]=seat?-2:2;game.board[capture?to:seat?20:4]=seat?2:-2;
    const result=match.move(game.turn,request(game,{card:'tiger',from,to}));assert.equal(result.error,undefined);assert.equal(game.phase,'finished');assert.equal(game.winner,game.players[seat].id);assert.match(game.reason,capture?/geschlagen/:/Tempel/);
    assert.ok(match.move(game.turn,request(game,{card:'crab',from:0,to:1})).error);
  }
});
test('Schüler auf Tempeln gewinnen nicht und Meister dürfen sich ohne Schachregel gefährden',()=>{
  const {game,match}=setup();game.board.fill(0);game.board[12]=1;game.board[22]=2;game.board[4]=-2;game.hands[0]=['tiger','crab'];game.turnSeat=0;game.turn='a';
  assert.equal(match.move('a',request(game,{card:'tiger',from:12,to:2})).error,undefined);assert.equal(game.phase,'active');assert.equal(game.winner,null);
});
test('erlaubt Passen ausschließlich bei vollständig blockierten Karten und tauscht dann zwingend',()=>{
  const {game,match,rules}=setup();game.board.fill(0);game.board[0]=2;for(let i=1;i<5;i++)game.board[i]=1;game.board[24]=-2;game.hands[0]=['crab','boar'];game.turnSeat=0;game.turn='a';
  assert.equal(rules.moves(game).length,0);assert.equal(rules.actions(game).length,2);const before=plain(game.board),old=game.exchange;
  assert.equal(match.move('a',request(game,{card:'boar',from:null,to:null})).error,undefined);assert.deepEqual(plain(game.board),before);assert.ok(game.hands[0].includes(old));assert.equal(game.exchange,'boar');assert.equal(game.turn,'b');
  const fresh=setup();assert.ok(fresh.match.move(fresh.game.turn,request(fresh.game,{card:fresh.game.hands[fresh.game.turnSeat][0],from:null,to:null})).error);
});
test('weist fremde Karten, falsche Personen, ungültige Felder und doppelte oder alte Anfragen zurück',()=>{
  const {game,match,rules}=setup(),move=rules.moves(game)[0],action=request(game,move),turn=game.turn;
  for(const patch of [{card:game.exchange},{from:'22'},{to:25},{ply:-1},{matchId:'fremd'}])assert.ok(match.move(turn,{...action,...patch}).error);
  assert.ok(match.move(turn==='a'?'b':'a',action).error);assert.equal(game.ply,0);
  assert.equal(match.move(turn,action).error,undefined);assert.ok(match.move(turn,action).error);assert.equal(game.ply,1);
});
test('Aufgabe, Timeout und persönliches Freigeben erhalten die fremde Ergebnissitzung',()=>{
  const {game,match}=setup();assert.ok(!match.release('a'));assert.equal(match.timeout(game).error,undefined);assert.equal(game.phase,'finished');assert.equal(game.turnDeadline,null);
  assert.ok(match.release('a'));assert.equal(match.getGame('a'),null);assert.equal(match.getGame('b'),game);
  assert.equal(match.activeGameCount(),0);assert.ok(match.resign('b').error);
});
test('begrenztes Animationsjournal und beide realen Zustände bleiben unter dem Versandbudget',()=>{
  const {game,match,rules}=setup();for(let i=0;i<30&&game.phase==='active';i++){const move=rules.actions(game)[i%rules.actions(game).length];match.move(game.turn,request(game,move));}
  for(const id of ['a','b']) {const state=match.snapshot(game,id);assert.ok(JSON.stringify(state).length<9000);assert.ok(state.events.length<=8);assert.equal(state.legal.length>0,state.phase==='active'&&state.turn==='you');}
});
for(const level of ['easy','medium','hard'])test('Computer '+level+' wählt einen legalen unmittelbaren Tempelsieg',()=>{
  const {game,computer,rules}=setup();game.board.fill(0);game.board[12]=2;game.board[4]=-2;game.turnSeat=0;game.hands[0]=['tiger','crab'];
  const before=JSON.stringify(game),move=computer.choose(game,level);assert.equal(move.to,2);assert.ok(rules.actions(game).some(m=>JSON.stringify(m)===JSON.stringify(move)));assert.equal(JSON.stringify(game),before);
});
test('schwere KI schützt den Meister vor einem unmittelbar möglichen Gegenschlag',()=>{
  const {game,computer,rules}=setup();game.board.fill(0);game.board[22]=2;game.board[21]=1;game.board[4]=-2;game.board[12]=-1;
  game.hands=[['boar','crab'],['tiger','crab']];game.exchange='horse';game.turnSeat=0;
  const move=computer.choose(game,'hard'),next=rules.apply(game,move);
  assert.ok(!rules.actions(next).some(reply=>rules.apply(next,reply).winnerSeat===1));
});
