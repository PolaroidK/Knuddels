const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {readBoard}=require('../knuddelrennen/read-race-board'),{fixture}=require('./leiter-client-fixture');
const root=path.resolve(__dirname,'../../../src/client/games/knuddelleiter');

test('enthält an allen hundert nummerierten Feldern kontrastreiche integrierte Medaillen und erhält quadratische Zellen',()=>{
  const image=readBoard(path.join(root,'assets/knuddelleiter-board-v5.png')),context={window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'app/knuddelleiter-geometry.js'),'utf8'),context);
  assert.equal(image.width,1254);assert.equal(image.height,1254);
  // Gemessene Ausweichplätze halten die Nummern von den gerenderten Leitern frei.
  const exceptions={3:[26.85,87.85],25:[47.7,73.7],35:[52.6,60.8],62:[22.5,35.0],71:[90.1,30.8]},centres=new Set();
  for(let number=1;number<=100;number++){
    const point=context.window.HogLeiterGeometry.point(number),row=Math.floor((number-1)/10),slot=(number-1)%10,column=row%2?9-slot:slot;
    assert.ok(Math.abs(point.x-(11.98+column*8.48))<.001);assert.ok(Math.abs(point.y-(88.25-row*8.48))<.001);centres.add(point.x+':'+point.y);
    const [x,y]=exceptions[number]||[point.x-2.15,point.y-2.18];let dark=0,light=0;
    for(let dy=-10;dy<=10;dy++)for(let dx=-12;dx<=12;dx++){const [r,g,b]=image.rgb(x*image.width/100+dx,y*image.height/100+dy);if(r<115&&g<95&&b<65)dark++;if(r>180&&g>150&&b>80)light++;}
    assert.ok(dark>=25&&light>=70,'Feld '+number+' benötigt lesbare integrierte Schrift auf heller Medaille.');
  }
  assert.equal(centres.size,100);
});

test('legt die gemessenen Schlangenwege tatsächlich auf das grüne Motiv im fertigen PNG',()=>{
  const image=readBoard(path.join(root,'assets/knuddelleiter-board-v5.png')),f=fixture();
  for(const route of f.context.HogLeiterGeometry.routes().filter(route=>route.type==='chute')){
    const controls=route.points.slice(1,-1);let matched=0;
    for(const point of controls){let green=0;for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){const [r,g,b]=image.rgb(point.x*image.width/100+x,point.y*image.height/100+y);if(g>r*1.12&&g>b*1.03&&g>35)green++;}if(green>=5)matched++;}
    assert.ok(matched/controls.length>=.7,'Route '+route.from+' muss dem echten Schlangenkörper folgen; goldene Kopf-/Schwanzstellen dürfen abweichen.');
  }
});

test('zeichnet nur Originalfiguren und trennt vier Figuren auf derselben tatsächlichen Zelle',()=>{
  const f=fixture(4),root=f.document.getElementById('board');f.game.players.forEach(player=>{player.position=50;});f.send();
  assert.equal(root.children.length,4);assert.ok(root.children.every(node=>node.tagName.toLowerCase()==='img'));assert.equal(new Set(root.children.map(node=>node.style.left+':'+node.style.top)).size,4);
  assert.ok(root.children.every(node=>node.src.includes('assets/figures/full/knuddel-')));assert.equal(root.querySelectorAll('.field').length,0);assert.equal(root.querySelectorAll('.route').length,0);
});
