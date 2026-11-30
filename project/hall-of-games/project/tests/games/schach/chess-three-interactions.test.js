const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),THREE=require('three');
const {parsePage}=require('../../support/client-dom');
const root=path.resolve(__dirname,'../../../src/client'),client=path.join(root,'games/schach/client');
function load(context,file){const source=fs.readFileSync(path.join(client,file),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/export function /g,'function ');vm.runInNewContext(source,context,{filename:file});}
function canvas(){const events={};return {events,addEventListener(name,work){(events[name]||(events[name]=[])).push(work);},setPointerCapture(){},getBoundingClientRect(){return {left:0,top:0,width:100,height:100};},dispatch(name,event){(events[name]||[]).forEach(work=>work(event));}};}

test('Kamerarahmen hält alle Modellgrenzen sichtbar und behält Schwarz beim Zurücksetzen',()=>{
  const node=canvas(),camera=new THREE.PerspectiveCamera(34,1,.1,50),context={THREE};load(context,'kamera-steuerung.js');
  const api=context.kameraSteuerung(node,camera,()=>{}),box=new THREE.Box3(new THREE.Vector3(-5,-.5,-5),new THREE.Vector3(5,2.5,5));api.frame(box);
  function inside(){for(const x of [-5,5])for(const y of [-.5,2.5])for(const z of [-5,5]){const p=new THREE.Vector3(x,y,z).project(camera);assert.ok(Math.abs(p.x)<=.921&&Math.abs(p.y)<=.921);}}
  inside();api.reset(true);assert.ok(camera.position.z<0);inside();api.action('left');inside();api.action('reset');assert.ok(camera.position.z<0);inside();
});

test('Kameraziehen und Zweifingergeste wählen kein Schachfeld als Zugziel',()=>{
  const node=canvas(),camera=new THREE.PerspectiveCamera(34,1,.1,50),picked=[];camera.position.set(0,10,0);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
  const context={THREE,window:{HogChessRules:{index:()=>0}}};load(context,'figuren-auswahl.js');context.auswahl(node,camera,{}, {a1:{x:0,z:0}},value=>picked.push(value));
  node.dispatch('pointerdown',{clientX:50,clientY:50});node.dispatch('click',{clientX:50,clientY:50});assert.equal(picked.length,1);
  node.dispatch('pointerdown',{clientX:50,clientY:50});node.dispatch('pointermove',{clientX:80,clientY:50});node.dispatch('click',{clientX:50,clientY:50});assert.equal(picked.length,1);
  node.dispatch('pointerdown',{clientX:50,clientY:50});node.dispatch('touchstart',{touches:[{},{}]});node.dispatch('click',{clientX:50,clientY:50});assert.equal(picked.length,1);
});

async function models(board){
  const document=parsePage('<body></body>'),frames=new Map(),group=new THREE.Group(),fields={};let serial=0,now=0;
  document.hidden=false;document.visibilityState='visible';
  const context={THREE,document,Promise,requestAnimationFrame(work){frames.set(++serial,work);return serial;},cancelAnimationFrame(id){frames.delete(id);},HogChessRules:{name:index=>'s'+index}};context.window=context;
  for(let i=0;i<64;i++)fields['s'+i]={x:i%8-3.5,z:3.5-Math.floor(i/8)};
  vm.runInNewContext(fs.readFileSync(path.join(root,'app/hog-runtime-activity.js'),'utf8'),context);
  load(context,'zug-animation.js');load(context,'figuren-darstellung.js');
  const loader={hole(name){const model=new THREE.Group();model.name=name;return Promise.resolve(model);}};
  const api=context.figurenDarstellung(group,fields,loader,()=>({schatten:true,material:'hoch'}),()=>{});
  await api.update({board,moves:[]});
  function tick(){now+=50;const work=[...frames.values()];frames.clear();work.forEach(fn=>fn(now));}
  return {api,group,document,tick,frames,fields,async finish(){for(let i=0;i<12;i++)tick();for(let i=0;i<8;i++)await Promise.resolve();}};
}

test('Rochade wartet auf König und Turm und pausiert beide Figuren im Hintergrund',async()=>{
  const board=Array(64).fill(0);board[4]=6;board[7]=4;const f=await models(board),next=board.slice();next[4]=0;next[7]=0;next[6]=6;next[5]=4;let done=false;
  const result=f.api.update({board:next,moves:[{move:{from:4,to:6,castle:'K'}}]}).then(()=>{done=true;});f.tick();f.tick();assert.equal(done,false);
  const before=f.group.children.map(model=>model.position.clone());f.document.hidden=true;f.document.visibilityState='hidden';f.document.dispatch('visibilitychange');
  for(let i=0;i<20;i++)f.tick();assert.equal(done,false);f.group.children.forEach((model,i)=>assert.ok(model.position.equals(before[i])));
  f.document.hidden=false;f.document.visibilityState='visible';f.document.dispatch('visibilitychange');await f.finish();await result;
  for(const [type,index] of [[6,6],[4,5]]){const model=f.group.children.find(x=>x.userData.schachFigur===type),at=f.fields['s'+index];assert.equal(model.position.x,at.x);assert.equal(model.position.y,0);assert.equal(model.position.z,at.z);}
});

test('Umwandlung ersetzt den Bauern erst nach seiner sichtbaren Landung',async()=>{
  const board=Array(64).fill(0);board[48]=1;const f=await models(board),pawn=f.group.children[0],next=board.slice();next[48]=0;next[56]=5;let done=false;
  const result=f.api.update({board:next,moves:[{move:{from:48,to:56,promotion:5}}]}).then(()=>{done=true;});f.tick();f.tick();assert.equal(done,false);assert.equal(f.group.children[0],pawn);assert.ok(pawn.position.y>0);
  await f.finish();await result;assert.equal(f.group.children.length,1);const queen=f.group.children[0];assert.notEqual(queen,pawn);assert.equal(queen.userData.schachFigur,5);assert.equal(queen.position.y,0);assert.equal(queen.position.z,f.fields.s56.z);
});
