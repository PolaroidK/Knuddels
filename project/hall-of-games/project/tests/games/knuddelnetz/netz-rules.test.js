const test=require('node:test'),assert=require('node:assert/strict');
const {setup,request,completeRound,plain}=require('./netz-fixture');
test('verwendet zwölf korrekte Ausgänge, drei Streckenwürfel und den doppelt belegten Bahnhofwürfel',()=>{
  const f=setup();assert.equal(Object.keys(f.geometry.exits).length,12);assert.equal(f.geometry.exits['1:0'],'H');assert.equal(f.geometry.exits['3:0'],'R');assert.equal(f.geometry.exits['21:3'],'H');
  assert.deepEqual([1,2,3,4,5,6].map(v=>f.tiles.face(0,v)),[0,1,2,3,4,5]);assert.deepEqual([1,2,3,4,5,6].map(v=>f.tiles.face(3,v)),[6,6,7,7,8,8]);
});
test('dreht und spiegelt die Kanten in derselben Reihenfolge wie die PNG-Kacheln',()=>{
  const {tiles}=setup();assert.equal(tiles.edges(8,0,false).join(''),'HR00');assert.equal(tiles.edges(8,1,true).join(''),'RH00');assert.equal(tiles.edges(8,1,false).join(''),'0HR0');
});
test('erzwingt Anschluss und Streckenart, erlaubt aber zunächst offene Enden',()=>{
  const {placement}=setup(),board=Array(49).fill(null);
  assert.ok(placement.check(board,0,1,0,false).valid);assert.match(placement.check(board,3,1,0,false).error,/Ausgang/);assert.ok(placement.check(board,3,3,0,false).valid);
  assert.ok(placement.check(board,0,24,0,false).error);board[1]=[0,0,0,1];assert.ok(placement.check(board,0,8,0,false).valid);assert.ok(placement.check(board,3,8,0,false).error);
  assert.ok(placement.check(board,0,1,0,false).error);for(const cell of [-1,49,1.5,'1',NaN])assert.ok(placement.check(board,0,cell,0,false).error);
  for(const rotation of [-1,4,1.5,'1',Infinity])assert.ok(placement.check(board,0,8,rotation,false).error);
});
test('trennt Überführungen bei Ausgängen und verbindet sie ausschließlich im Bahnhof',()=>{
  const f=setup(),board=Array(49).fill(null);
  for(let at=0;at<7;at++){board[21+at]=[0,1,0,1];board[at*7+3]=[3,0,0,1];}board[24]=[6,0,0,1];
  let score=f.scoring.score(board);assert.deepEqual(plain(score.exitGroups).sort(),[2,2]);assert.equal(score.networks,8);assert.equal(score.highway,7);assert.equal(score.railway,7);assert.equal(score.centres,5);assert.equal(score.errors,0);assert.equal(score.total,27);
  board[24]=[14,1,0,1];score=f.scoring.score(board);assert.deepEqual(plain(score.exitGroups),[4]);assert.equal(score.networks,12);assert.equal(score.total,31);
});
test('zählt längste einfache Wege ohne Abzweigungen oder doppelte Felder',()=>{
  const f=setup(),board=Array(49).fill(null);board[24]=[9,0,0,1];for(const field of [17,31])board[field]=[0,0,0,1];for(const field of [23,25])board[field]=[0,1,0,1];assert.equal(f.longest(board,'H'),3);
  board.fill(null);board[0]=[1,1,0,1];board[1]=[1,2,0,1];board[7]=[1,0,0,1];board[8]=[1,3,0,1];assert.equal(f.longest(board,'H'),4);assert.equal(f.longest(board,'R'),0);
});
test('zieht Fehler nur für offene Enden innerhalb des Bretts ab',()=>{
  const f=setup(),board=Array(49).fill(null);board[1]=[0,0,0,1];let score=f.scoring.score(board);assert.equal(score.errors,1);assert.equal(score.highway,1);assert.equal(score.total,0);
  board[8]=[1,3,0,1];score=f.scoring.score(board);assert.equal(score.errors,1);assert.deepEqual(plain(score.openEnds),[[8,3]]);
});
test('vergibt genau 45 Punkte für ein Netz mit allen zwölf Ausgängen',()=>{
  const f=setup(),board=Array.from({length:49},()=>[9,0,0,1]);for(const [field,rotation] of [[3,1],[45,3],[7,0],[35,0],[13,2],[41,2]])board[field]=[11,rotation,0,1];assert.equal(f.networks.inspect(board).networks,45);
});
test('verhindert doppelte Würfelnutzung, alte Revisionen und einen vorzeitigen Rundenabschluss',()=>{
  const f=setup(),p=f.game.players[0],move=f.rules.moves(p,f.game.dice,false)[0],action=request(f.game,p,move);assert.ok(!f.match.place(p.id,action).error);assert.ok(f.match.place(p.id,action).error);assert.ok(f.match.ready(p.id,request(f.game,p)).error);
  const duplicate=f.rules.moves(p,f.game.dice,false)[0];assert.ok(f.match.place(p.id,request(f.game,p,{...duplicate,source:move.source})).error);
  assert.ok(f.match.place(p.id,{...request(f.game,p,duplicate),matchId:'fremd'}).error);assert.ok(f.match.place('fremd',action).error);
});
test('begrenzt Spezialstücke auf eines je Runde, drei insgesamt und jedes nur einmal',()=>{
  const f=setup({solo:true}),p=f.game.players[0];
  for(let round=1;round<=3;round++){
    const move=f.rules.moves(p,f.game.dice).find(m=>m.source.startsWith('s'));assert.ok(move);assert.ok(!f.match.place(p.id,request(f.game,p,move)).error);assert.equal(f.rules.available(p,f.game.dice).filter(i=>i.source.startsWith('s')).length,0);assert.ok(!completeRound(f,p).error);
    assert.equal(new Set(p.specials).size,round);
  }
  assert.equal(p.specials.length,3);assert.equal(f.rules.available(p,f.game.dice).filter(i=>i.source.startsWith('s')).length,0);
});
test('teilt Würfel, erhält unabhängige Bretter und wartet vor der nächsten Runde auf beide Personen',()=>{
  const f=setup(),[a,b]=f.game.players;assert.ok(!completeRound(f,a).error);assert.equal(a.ready,true);assert.equal(f.game.round,1);assert.equal(b.board.filter(Boolean).length,0);assert.ok(!completeRound(f,b).error);assert.equal(f.game.round,2);assert.equal(a.ready,false);assert.equal(a.used,0);assert.notEqual(a.board,b.board);
});
test('spielt sieben echte Runden, löst Gleichstand nach Fehlern auf und hält Zustände klein',()=>{
  const f=setup({roll:()=>[1,2,4,5]});let longest=0;
  while(f.game.phase==='active')for(const p of f.game.players){if(f.game.phase==='active'){assert.ok(!completeRound(f,p).error);longest=Math.max(longest,JSON.stringify(f.match.snapshot(f.game,p.id)).length);}}
  assert.equal(f.game.round,7);assert.equal(f.game.winner,null);assert.equal(f.game.players[0].score.total,f.game.players[1].score.total);assert.ok(longest<9000);assert.ok(f.match.place('a',request(f.game,f.game.players[0])).error);assert.equal(f.match.activeGameCount(),0);
});
test('beendet Solo ohne erfundene Siegschwelle und gibt alte Partien einzeln frei',()=>{
  const f=setup({solo:true});while(f.game.phase==='active')assert.ok(!completeRound(f,f.game.players[0]).error);assert.equal(f.game.winner,null);assert.ok(Number.isInteger(f.game.players[0].score.total));assert.ok(f.match.release('a'));assert.equal(f.match.getGame('a'),null);
});

test('entscheidet bei gleicher Punktzahl anhand der geringeren Fehlerzahl',()=>{
  const f=setup(),[a,b]=f.game.players;f.game.round=7;a.used=15;b.used=15;
  f.scoring.score=board=>({total:20,errors:board===a.board?2:3});
  assert.ok(!f.match.ready(a.id,request(f.game,a)).error);assert.ok(!f.match.ready(b.id,request(f.game,b)).error);assert.equal(f.game.winner,'a');
});
test('liefert für jede Computerstufe legale Entscheidungen und eine vollständige Partie',()=>{
  for(const level of ['easy','medium','hard']){
    const f=setup({solo:true}),p=f.game.players[0];let count=0;const started=Date.now();
    while(f.game.phase==='active'){
      const move=f.computer.choose(f.game,p,level),input=request(f.game,p,move),result=move.ready?f.match.ready(p.id,input):f.match.place(p.id,input);assert.ok(!result.error,result.error);assert.ok(++count<60);
    }
    assert.equal(f.game.round,7);assert.ok(Date.now()-started<10000,level+': Computerplanung dauert zu lange');
  }
});
