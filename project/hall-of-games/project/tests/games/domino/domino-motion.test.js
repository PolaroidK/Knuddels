const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parsePage,createElement}=require('../../support/client-dom'),{root}=require('./domino-fixture');
function fixture(reduced=false){
 const document=parsePage('<html><body><img id="stock-image"><div id="hand"><span id="draw-target"></span></div></body></html>'),animations=[];
 document.createElement=tag=>{const n=createElement(tag);n.animate=()=>({finished:new Promise(resolve=>animations.push(resolve))});return n;};
 for(const n of document.querySelectorAll('*'))n.getBoundingClientRect=()=>({left:10,top:10,width:50,height:100});
 const context={document,console,matchMedia:()=>({matches:reduced}),HogDominoImages:{image:(id,angle,back)=>{assert.equal(id,null);assert.equal(back,true);return document.createElement('img');}}};
 context.window=context;const sounds=require('../../support/defeat-sound').attach(context,'domino',{lifecycle:true});
 vm.runInNewContext(fs.readFileSync(path.join(root,'project/src/client/games/domino/app/domino-motion.js'),'utf8'),context);
 let done=0;const play=()=>context.HogDominoMotion.play({actor:()=>document.getElementById('draw-target')},{},{type:'draw',seat:1},()=>done++);
 const finish=async()=>{animations.shift()();await new Promise(resolve=>setImmediate(resolve));};
 return {document,sounds,play,finish,done:()=>done};
}
test('die echte verdeckte Ziehanimation vertont erst die Landung und nie eine fremde Steinseite',async()=>{
 const f=fixture();f.play();assert.equal(f.done(),0);assert.equal(f.sounds.all.length,0);assert.equal(f.document.querySelectorAll('.domino-flight').length,1);await f.finish();assert.equal(f.done(),1);assert.equal(f.document.querySelectorAll('.domino-flight').length,0);assert.equal(f.sounds.all.filter(url=>url.includes('hog-piece-place.wav')).length,1);
});
test('Ausschalten während der echten Animation und verborgene Ansichten verwerfen den vorgemerkten Ton',async()=>{
 const f=fixture();f.play();f.sounds.setEnabled(false);f.sounds.setEnabled(true);await f.finish();assert.equal(f.sounds.all.length,0);assert.equal(f.done(),1);
 const hidden=fixture();hidden.play();hidden.document.hidden=true;await hidden.finish();assert.equal(hidden.sounds.all.length,0);assert.equal(hidden.done(),1);
});
test('reduzierte Bewegung schließt den bestätigten Zug ohne Warteanimation genau einmal ab',()=>{
 const f=fixture(true);f.play();assert.equal(f.done(),1);assert.equal(f.sounds.all.length,1);
});
