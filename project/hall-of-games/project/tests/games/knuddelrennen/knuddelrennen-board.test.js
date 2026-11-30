const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {readBoard}=require('./read-race-board'),{setup}=require('./rennen-fixture');
const root=path.resolve(__dirname,'../../../src/client');
test('alle 72 Trefferkoordinaten liegen auf echten integrierten Goldmulden im neuen Brett-PNG',()=>{
 const board=readBoard(path.join(root,'assets/boards/knuddelrennen-raceboard-v2.png')),context={window:{}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'games/knuddelrennen/app/knuddelrennen-lane-coordinates.js'),'utf8'),context);
 const {rules}=setup();assert.equal(board.width,1672);assert.equal(board.height,941);let count=0;
 for(const sum of rules.sums){const row=context.window.HogRennenLanes[sum];assert.equal(row.slots.length,rules.length(sum)+1);let previous=row.slots[0];
  for(const slot of row.slots.slice(1)){assert.ok(slot>previous&&slot<85);previous=slot;let gold=0;
   for(const radius of [21,22,23,24])for(let angle=0;angle<32;angle++){const [r,g,b]=board.rgb(slot*board.width/100+radius*Math.cos(angle*Math.PI/16),row.y*board.height/100+radius*Math.sin(angle*Math.PI/16));if(r>115&&g>65&&r>g*1.05&&g>b*1.2)gold++;}
   assert.ok(gold>=25,'Bahn '+sum+', Mulde '+(count+1)+': Figur muss auf einem echten Goldring liegen, gefunden '+gold);count++;
  }
 }
 assert.equal(count,72);
});
test('Renderer verwendet die erhaltene Rennfigurenfamilie und setzt keine permanenten Mulden oder Zahlen darüber',()=>{
 const source=fs.readFileSync(path.join(root,'games/knuddelrennen/app/knuddelrennen-board.js'),'utf8');
 assert.match(source,/figures\/race\/knuddelrennen-runner-/);assert.doesNotMatch(source,/progress-hole|lane-label|race-hole/);
 assert.match(source,/HogRuntimeActivity\.animation/);
});
