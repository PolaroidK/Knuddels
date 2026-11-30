const test=require('node:test'),assert=require('node:assert/strict');
const {setup,request,plain}=require('./domino-fixture');
const find=(f,a,b)=>f.tiles.list().find(t=>t.a===a&&t.b===b).id;
function situation(f,{hands,stock=[],left=6,right=6,current=0}={}){
 const g=f.game;g.chain=[{id:1,tile:find(f,Math.min(left,right),Math.max(left,right)),left,right,seat:1}];g.current=current;g.drawn=false;g.stock=stock;g.passes=0;
 hands.forEach((hand,i)=>g.players[i].hand=hand);return g;
}
test('hat genau 28 eindeutige Doppel-Sechser-Steine und verteilt 7 beziehungsweise 5',()=>{
 for(const count of [2,3,4]){const f=setup(3,count),ids=f.game.players.flatMap(p=>Array.from(p.hand)).concat(Array.from(f.game.stock));assert.equal(new Set(ids).size,28);assert.equal(ids.length,28);assert.ok(f.game.players.every(p=>p.hand.length===(count===2?7:5)));}
 const f=setup();assert.equal(f.tiles.list().filter(t=>t.a===t.b).length,7);assert.equal(f.tiles.get(-1),null);assert.equal(f.tiles.get('1'),null);assert.equal(f.tiles.get(28),null);
});
test('beginnt mit dem höchsten ausgeteilten Doppelstein, sonst mit der höchsten Summe',()=>{
 const f=setup();assert.deepEqual(plain(f.rules.opening([{hand:[find(f,0,0)]},{hand:[find(f,5,6)]}])),{seat:0,tile:find(f,0,0)});
 assert.equal(f.rules.opening([{hand:[find(f,4,4)]},{hand:[find(f,6,6)]}]).seat,1);
 assert.equal(f.rules.opening([{hand:[find(f,0,6)]},{hand:[find(f,3,4)]}]).seat,1);
});
test('prüft beide Enden und richtet die passenden Hälften ohne dritte Abzweigung aus',()=>{
 const f=setup(),id=find(f,2,6),chain=[{left:6,right:2}];assert.equal(f.rules.moves([id],chain,null).length,2);
 const a=f.rules.placed(id,'left',chain,0,1),b=f.rules.placed(id,'right',chain,0,2);assert.equal(a.right,6);assert.equal(b.left,2);
 assert.ok(!f.rules.moves([id],chain,null).some(x=>x.side==='top'));assert.equal(f.rules.moves([find(f,0,0)],chain,null).length,0);
});
test('weist fremde Steine, ungültige Seiten, falsches Zugrecht und alte Revisionen ab',()=>{
 const f=setup(),g=f.game,seat=g.current,move=f.rules.options(g,seat).moves[0],action=request(g,{type:'place',...move});
 assert.ok(f.match.act(g,(seat+1)%g.players.length,action).error);assert.ok(f.match.act(g,seat,request(g,{type:'place',tile:99,side:'start'})).error);
 assert.ok(f.match.act(g,seat,{...action,matchId:'alt'}).error);assert.ok(f.match.act(g,seat,{...action,side:'oben'}).error);
 assert.ok(!f.match.act(g,seat,action).error);assert.ok(f.match.act(g,g.current,action).error);assert.equal(g.chain.length,1);
});
test('zieht genau einen Stein, hält den Zug und erlaubt danach nur Passen oder Anlegen',()=>{
 const f=setup(),g=situation(f,{hands:[[find(f,0,0)],[find(f,1,1)]],stock:[find(f,0,2),find(f,0,1)]});
 assert.ok(f.match.act(g,0,request(g,{type:'pass'})).error);assert.ok(!f.match.act(g,0,request(g,{type:'draw'})).error);
 assert.equal(g.current,0);assert.equal(g.players[0].hand.length,2);assert.ok(f.match.act(g,0,request(g,{type:'draw'})).error);
 assert.ok(!f.match.act(g,0,request(g,{type:'pass'})).error);assert.equal(g.current,1);assert.equal(g.phase,'active');
});
test('erzwingt einen passenden gezogenen Stein und verbietet freiwilliges Ziehen bei passender Hand',()=>{
 const f=setup(),g=situation(f,{hands:[[find(f,0,0)],[find(f,1,1)]],stock:[find(f,0,6)]});
 f.match.act(g,0,request(g,{type:'draw'}));assert.equal(f.rules.options(g,0).canPass,false);assert.ok(f.match.act(g,0,request(g,{type:'pass'})).error);
 assert.ok(f.match.act(g,0,request(g,{type:'draw'})).error);assert.ok(!f.match.act(g,0,request(g,{type:'place',tile:find(f,0,6),side:'left'})).error);
 assert.equal(g.chain[0].left,0);
});
test('beendet eine geleerte Hand sofort und wertet eine Blockade nach den Restaugen',()=>{
 const f=setup(),g=situation(f,{hands:[[find(f,0,6)],[find(f,1,1)]]});
 f.match.act(g,0,request(g,{type:'place',tile:find(f,0,6),side:'left'}));assert.equal(g.phase,'finished');assert.equal(g.reason,'hand');assert.equal(g.winner,'human');
 const b=setup(),blocked=situation(b,{hands:[[find(b,0,0)],[find(b,1,1)]]});
 b.match.act(blocked,0,request(blocked,{type:'pass'}));b.match.act(blocked,1,request(blocked,{type:'pass'}));assert.equal(blocked.reason,'blocked');assert.equal(blocked.winner,'human');
});
test('behandelt gleiche Restaugen als Unentschieden und keine volle Passrunde mit Vorrat als Blockade',()=>{
 const f=setup(),g=situation(f,{hands:[[find(f,0,2)],[find(f,1,1)]]});
 f.match.act(g,0,request(g,{type:'pass'}));f.match.act(g,1,request(g,{type:'pass'}));assert.deepEqual(plain(g.winners),[0,1]);assert.equal(f.snapshot(g,'human').outcome,'draw');
 const b=setup(),h=situation(b,{hands:[[find(b,0,0)],[find(b,1,1)]],stock:[find(b,0,1),find(b,0,2),find(b,0,3),find(b,0,4)]});
 for(let seat=0;seat<2;seat++){b.match.act(h,seat,request(h,{type:'draw'}));b.match.act(h,seat,request(h,{type:'pass'}));}assert.equal(h.phase,'active');
});
test('veröffentlicht weder fremde Hände noch Vorratsreihenfolge oder fremde Ziehwerte',()=>{
 const f=setup(),g=situation(f,{hands:[[find(f,0,0)],[find(f,1,1)]],stock:[find(f,0,2)],current:1});
 f.match.act(g,1,request(g,{type:'draw'}));const state=f.snapshot(g,'human');assert.ok(!('stock' in state));assert.ok(state.players.every(p=>!('hand' in p)&&p.total===null));assert.ok(!('tile' in state.events.at(-1)));assert.deepEqual(plain(state.hand),[find(f,0,0)]);
 assert.ok(JSON.stringify(state).length<9000);
});
test('nutzt für Computer ausschließlich eigene Steine und öffentliche Informationen',()=>{
 const f=setup(),g=f.game;g.current=1;const a=f.computer.view(g),choice=plain(f.computer.choose(a,'hard'));
 g.players[0].hand.reverse();g.stock.reverse();assert.deepEqual(plain(f.computer.view(g)),plain(a));assert.deepEqual(plain(f.computer.choose(f.computer.view(g),'hard')),choice);
});
test('spielt mit allen drei Stufen vollständige, konservierende und regelgerechte Partien',()=>{
 for(const count of [2,3,4])for(const level of ['easy','medium','hard'])for(let seed=1;seed<=18;seed++){
  const f=setup(seed,count),g=f.game;let actions=0;
  while(g.phase==='active'&&actions++<300){const choice=f.computer.choose(f.computer.view(g),level),result=f.match.act(g,g.current,request(g,choice));assert.ok(!result.error,result.error);
   const all=g.players.flatMap(p=>Array.from(p.hand)).concat(Array.from(g.stock),Array.from(g.chain,p=>p.tile));assert.equal(all.length,28);assert.equal(new Set(all).size,28);
   for(let i=1;i<g.chain.length;i++)assert.equal(g.chain[i-1].right,g.chain[i].left);
   assert.ok(JSON.stringify(f.snapshot(g,'human')).length<9000);
  }assert.equal(g.phase,'finished',`${count}/${level}/${seed}`);assert.ok(g.winners.length);
 }
});
test('gibt bestätigte Abschlüsse frei und verhindert alte oder fremde Aufgaben',()=>{
 const f=setup(),g=f.game;assert.ok(f.match.resign('fremd',request(g)).error);assert.ok(f.match.resign('human',{matchId:'alt',revision:0}).error);
 assert.ok(!f.match.resign('human',request(g)).error);assert.equal(f.snapshot(g,'human').outcome,'');assert.equal(f.match.activeGameCount(),0);assert.equal(f.match.release('human'),true);assert.equal(f.match.getGame('human'),null);
});
