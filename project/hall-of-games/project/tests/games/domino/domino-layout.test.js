const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {root}=require('./domino-fixture');
function fixture(){const c={window:{}};for(const file of ['backend/games/domino/domain/DominoTiles.js','client/games/domino/app/domino-geometry.js','client/games/domino/app/domino-layout.js'])vm.runInNewContext(fs.readFileSync(path.join(root,'project/src',file),'utf8'),c);const w=c.window;return {tiles:w.HogDominoTiles,g:w.HogDominoGeometry,engine:w.HogDominoLayout.create(w.HogDominoTiles,w.HogDominoGeometry)};}
test('legt auch lange Ketten mit querstehenden Doppeln ohne Kollisionen und mit echten Anschlüssen',()=>{
 const {tiles,g,engine}=fixture();let seed=42;
 for(let n=0;n<1000;n++){const ids=Array.from({length:28},(_,i)=>i);for(let i=27;i>0;i--){seed=(seed*1664525+1013904223)>>>0;const j=seed%(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
  const result=engine.layout(ids.map((tile,id)=>({id,tile,left:tiles.get(tile).a,right:tiles.get(tile).b}))),s=result.slots;
  for(let i=0;i<s.length;i++){const a=engine.bounds(s[i]);assert.ok(a.left>=0&&a.right<=result.width);assert.ok(a.top>=0&&a.bottom<=result.height);assert.equal(Math.max(s[i].w,s[i].h)/Math.min(s[i].w,s[i].h),2);
   for(let j=0;j<i;j++)assert.equal(engine.intersects(s[i],s[j]),false,`${n}:${i}/${j}`);
   if(i){const b=engine.bounds(s[i-1]),xOverlap=Math.min(a.right,b.right)-Math.max(a.left,b.left),yOverlap=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
    assert.ok(xOverlap>0&&Math.min(Math.abs(a.top-b.bottom),Math.abs(b.top-a.bottom))===g.gap||yOverlap>0&&Math.min(Math.abs(a.left-b.right),Math.abs(b.left-a.right))===g.gap);
   }
  }
 }
});
test('beginnt mit einer zentrierten Kette und verändert dabei keine Anschlussgeometrie',()=>{
 const {tiles,g,engine}=fixture(),chain=[{id:1,tile:27,left:6,right:6},{id:2,tile:6,left:6,right:0}],model=engine.layout(chain),first=engine.bounds(model.slots[0]),last=engine.bounds(model.slots[1]);
 assert.equal((first.left+last.right)/2,g.worldWidth/2);assert.equal(first.top+first.bottom,2*g.startY);assert.equal(last.left-first.right,g.gap);
});
test('erhält Pips und Materialproportionen in beiden PNG-Orientierungen und auf Rückseiten',()=>{
 const {tiles,g}=fixture(),assets=path.join(root,'project/src/client/games/domino/assets');
 for(const tile of tiles.list())for(const horizontal of [false,true]){const png=fs.readFileSync(path.join(assets,'tiles','stone-'+tile.id+(horizontal?'-h':'')+'.png'));assert.equal(png.readUInt32BE(16),horizontal?g.png.height:g.png.width);assert.equal(png.readUInt32BE(20),horizontal?g.png.width:g.png.height);}
 for(let value=0;value<=6;value++)assert.equal(g.pips[value].length,value);
 for(const name of ['back.png','back-h.png'])assert.ok(fs.existsSync(path.join(assets,'tiles',name)));
});
