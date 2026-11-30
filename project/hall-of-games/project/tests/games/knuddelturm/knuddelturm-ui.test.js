const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),THREE=require('three');
const {parsePage}=require('../../support/client-dom');
const root=path.resolve(__dirname,'../../../src'),game='client/games/knuddelturm/';
async function settle(){for(let i=0;i<12;i++)await Promise.resolve();}
function fixture(withSound=false){
  const backend={HOG:{game:{},core:{}}};
  for(const name of ['core/HogPlayerColours','games/knuddelturm/domain/TowerGeometry','games/knuddelturm/domain/TowerPhysics','games/knuddelturm/domain/KnuddelturmMatch'])vm.runInNewContext(fs.readFileSync(path.join(root,'backend',name+'.js'),'utf8'),backend);
  const geometry=backend.HOG.game.towerGeometry,match=backend.HOG.game.createKnuddelturmMatch(geometry,backend.HOG.game.createTowerPhysics(geometry)),current=match.start([{id:'1',nick:'PremiumTestMitLangemNick'},{id:'2',nick:'Mika (KI)'}]).game;
  const document=parsePage(fs.readFileSync(path.join(root,game,'index.html'),'utf8')),updates=[],landings=[];let prior=null;
  const context={document,Promise,Date,HogTowerThree:{create(){return {cancelPull(){},reset(){},update(next){updates.push(next);const moving=next.held&&!(prior&&prior.held)||prior&&prior.held&&!next.held||next.result&&next.result.collapsed;prior=next;return moving?new Promise(resolve=>landings.push(resolve)):Promise.resolve();}};}}};context.window=context;
  const sounds=withSound?require('../../support/defeat-sound').attach(context,'knuddelturm',withSound):[];
  for(const file of ['client/app/game-notice.js','client/app/hog-board-result.js',game+'app/knuddelturm-block.js',game+'app/knuddelturm-view.js'])vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),context);
  context.HogBoardResult.install(document);
  return {sounds,document,context,current,match,updates,landings,send(){context.HogTowerView.render(JSON.parse(JSON.stringify(match.snapshot(current,'1'))));},async land(){assert.ok(landings.length);landings.shift()();await settle();}};
}

test('Der persönliche Sieg erklingt erst im sichtbaren Abschluss',async()=>{const f=fixture({lifecycle:true});f.send();await settle();f.match.resign('2');f.send();await settle();assert.equal(f.sounds.wins.length,1);});

test('Turmablage erklingt nach der Landung und bleibt zentral stumm schaltbar',async()=>{
  const f=fixture({lifecycle:true}),count=name=>f.sounds.all.filter(url=>url.includes('hog-'+name+'.wav')).length;
  f.send();await settle();assert.equal(count('game-start'),1);
  f.match.select('1','tower-1-0');f.send();await settle();f.match.pull('1',1,.5);f.send();await f.land();
  const option=f.match.snapshot(f.current,'1').held.placementOptions[0];f.match.place('1',option.layer,option.slot);f.send();assert.equal(count('piece-place'),0);await f.land();assert.equal(count('piece-place'),1);
  f.sounds.setEnabled(false);const before=f.sounds.all.length;f.context.HogTowerView.showError('Abgewiesen');assert.equal(f.sounds.all.length,before);
});

test('Niederlagenton wartet auf den vollständigen Einsturz',async()=>{
  const f=fixture(true);f.send();await settle();f.match.resign('1');f.current.collapsed=true;f.send();
  assert.equal(f.sounds.length,0);await f.land();f.send();await settle();assert.equal(f.sounds.length,1);
});

test('Turmanfragen bleiben bis zur Bestätigung gesperrt; Uhrstände löschen keinen Fehler',async()=>{
  const f=fixture();f.send();await settle();let requests=0;
  const request=()=>f.context.HogTowerView.request(()=>{requests++;return true;});
  assert.equal(request(),true);f.send();assert.equal(request(),false);assert.equal(requests,1);
  f.context.HogTowerView.showError('Dieser Klotz ist geschützt.');f.send();assert.equal(f.document.getElementById('selection').textContent,'Dieser Klotz ist geschützt.');
  assert.equal(request(),true);assert.equal(requests,2);
  f.match.select('1','tower-1-0');f.send();await settle();assert.equal(f.document.getElementById('selection').textContent,'Klotz längs herausziehen');
  f.context.HogTowerView.render({...f.match.snapshot(f.current,'1'),notice:'Die Hall of Games wird gerade aktualisiert.'});await settle();assert.match(f.document.getElementById('selection').textContent,/aktualisiert/);
});

test('schnelle Turmzustände warten auf Ziehen, Ablage und Einsturz; nur ein Ergebnis bleibt sichtbar',async()=>{
  const f=fixture();f.send();await settle();f.match.select('1','tower-1-0');f.send();await settle();f.match.pull('1',1,.5);f.send();
  const option=f.match.snapshot(f.current,'1').held.placementOptions[0];f.match.place('1',option.layer,option.slot);f.send();
  assert.equal(f.document.getElementById('resign').disabled,true);assert.equal(f.updates.at(-1).phase,'holding');
  await f.land();assert.equal(f.updates.at(-1).turn,'opponent');assert.equal(f.landings.length,1);
  f.match.resign('1');f.current.collapsed=true;f.send();assert.equal(f.document.getElementById('scene-message').hidden,true);
  await f.land();assert.equal(f.document.getElementById('scene-message').hidden,true);await f.land();
  assert.equal(f.document.getElementById('scene-message').hidden,false);assert.equal(f.document.getElementById('selection').textContent,'');assert.equal(f.document.getElementById('resign').hidden,true);
  f.send();await settle();assert.equal(f.document.querySelectorAll('.hog-board-result').length,1);assert.equal(f.landings.length,0);
  assert.equal(f.context.HogTowerView.request(()=>{throw Error('Kein Endzug erlaubt');}),false);
});

function load(context,name){let source=fs.readFileSync(path.join(root,game,'client',name+'.js'),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/export (function|const) /g,'$1 ');vm.runInNewContext(source,context);}
function target(){const handlers={};return {handlers,addEventListener(name,fn){(handlers[name]||=[]).push(fn);},setPointerCapture(){},hasPointerCapture(){return false;}};}
test('Turmkamera hält gewachsenen Turm, Ablage und beide Figuren in Hoch- und Querformat im Bild',()=>{
  const context={THREE};load(context,'tower-camera');
  for(const aspect of [374/592,800/710,604/314]){
    const camera=new THREE.PerspectiveCamera(34,aspect,.1,100),api=context.createTowerCamera(camera,target(),target(),()=>true),held={position:{x:0,y:5,z:0},orientation:'x',direction:1};
    for(const height of [6.72,9.5]){for(let i=0;i<100;i++)api.update(height,held);for(const point of context.towerCameraPoints(height,held)){const p=point.clone().project(camera);assert.ok(Math.abs(p.x)<.92&&Math.abs(p.y)<.89,JSON.stringify({aspect,height,p}));}}
    api.reset();for(let i=0;i<100;i++)api.update(9.5);assert.ok(camera.position.x<0&&camera.position.z>0);
  }
});

test('goldene Auswahl- und Ablagekonturen enthalten wirklich Liniengeometrie',async()=>{
  const {RoundedBoxGeometry}=await import('three/addons/geometries/RoundedBoxGeometry.js'),context={THREE,RoundedBoxGeometry};load(context,'tower-blocks');load(context,'tower-placement-targets');
  const material=new THREE.MeshBasicMaterial(),line=new THREE.LineBasicMaterial(),block=context.createTowerBlock({walnut:material,endgrain:material,legal:line,selected:line});
  assert.ok(block.userData.legalMesh.geometry.getAttribute('position').count>=24);assert.ok(block.userData.selectedMesh.geometry.getAttribute('position').count>=24);
  const scene=new THREE.Scene(),targets=context.createPlacementTargets(scene);targets.update({canPlace:true,held:{placementOptions:[{layer:12,slot:1,position:{x:0,y:7,z:0},orientation:'x'}]}});
  assert.ok(targets.root.children[0].children[1].geometry.getAttribute('position').count>=24);
});

test('Turmbewegung und Einsturz schließen erst an ihrer sichtbaren Endposition ab',()=>{
  const context={THREE,performance:{now:()=>0}};load(context,'tower-motion');const node=new THREE.Group(),item={position:{x:1,y:3,z:0},direction:1,orientation:'x'};
  context.startPull(node,item,{LENGTH:3},0);context.animateBlockMotion(node,300);assert.ok(node.userData.motion);context.animateBlockMotion(node,620);assert.equal(node.userData.motion,undefined);assert.equal(node.position.x,3.45);
  context.startPlacement(node,item,620);context.animateBlockMotion(node,900);assert.ok(node.position.y>3);context.animateBlockMotion(node,1560);assert.equal(node.userData.motion,undefined);assert.equal(node.position.x,1);
  const tower=new THREE.Group(),collapse=context.createCollapseMotion(tower),state={result:{collapsed:true,fall:{x:1,z:0}},tilt:{x:0,z:0}};collapse.sync(state,0);assert.equal(collapse.update(state,1000),true);assert.equal(collapse.update(state,1300),false);assert.ok(tower.rotation.z<-1);
});
